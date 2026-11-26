require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

// Load all 7 relevant models (Read-only usage only)
const Document = require("../modules/documents/models/document.model");
const LmsDocument = require("../modules/lms/models/lmsDocument.model");
const Certificate = require("../modules/lms/models/certificate.model");
const Assignment = require("../modules/lms/models/assignment.model");
const Session = require("../modules/lms/models/session.model");
const Course = require("../modules/lms/models/course.model");
const VideoLecture = require("../modules/lms/models/videoLecture.model");

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

function isCloudinaryUrl(url) {
  return typeof url === "string" && url.includes("cloudinary.com");
}

function detectResourceTypeFromUrl(url) {
  if (!url) return "unknown";
  if (url.includes("/raw/upload/")) return "raw";
  if (url.includes("/image/upload/")) return "image";
  if (url.includes("/video/upload/")) return "video";
  return "unknown";
}

function isLikelyPdf(url, explicitType = "", mimeType = "") {
  const u = (url || "").toLowerCase();
  const t = (explicitType || "").toLowerCase();
  const m = (mimeType || "").toLowerCase();
  return u.endsWith(".pdf") || u.includes(".pdf?") || t === "pdf" || m === "application/pdf";
}

async function checkUrlAccessibility(url) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(url, { method: "HEAD", signal: controller.signal });
    clearTimeout(timeout);

    const contentLength = res.headers.get("content-length");
    const contentType = res.headers.get("content-type") || "";
    return {
      accessible: res.ok,
      httpStatus: res.status,
      remoteSize: contentLength ? Number(contentLength) : null,
      remoteContentType: contentType,
      error: res.ok ? null : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      accessible: false,
      httpStatus: null,
      remoteSize: null,
      remoteContentType: null,
      error: err.message,
    };
  }
}

async function runAudit() {
  if (!MONGO_URI) {
    console.error("Error: MONGO_URI not found in .env");
    process.exit(1);
  }

  console.log("Connecting to MongoDB (Read-Only Audit)...");
  await mongoose.connect(MONGO_URI);
  console.log("Connected!\n");

  const rawEntries = [];

  // 1. Document collection
  const docs = await Document.find({ fileUrl: /cloudinary\.com/i }).lean();
  for (const d of docs) {
    rawEntries.push({
      collection: "documents",
      recordId: d._id.toString(),
      fieldPath: "fileUrl",
      title: d.title || d.fileName || "",
      sourceUrl: d.fileUrl,
      publicId: d.publicId || "",
      schemaResourceType: d.resourceType || detectResourceTypeFromUrl(d.fileUrl),
      dbFileSize: d.fileSize || null,
      explicitFormat: d.mimeType || "",
      courseId: d.courseId ? d.courseId.toString() : "",
      categoryOrScope: `${d.scope || ""}/${d.category || ""}`,
    });
  }

  // 2. LmsDocument collection
  const lmsDocs = await LmsDocument.find({ fileUrl: /cloudinary\.com/i }).lean();
  for (const d of lmsDocs) {
    rawEntries.push({
      collection: "lmsdocuments",
      recordId: d._id.toString(),
      fieldPath: "fileUrl",
      title: d.title || "",
      sourceUrl: d.fileUrl,
      publicId: d.publicId || "",
      schemaResourceType: d.resourceType || detectResourceTypeFromUrl(d.fileUrl),
      dbFileSize: d.fileSize || null,
      explicitFormat: d.fileType || "",
      courseId: d.courseId ? d.courseId.toString() : "",
      categoryOrScope: "lms_material",
    });
  }

  // 3. Certificate collection
  const certs = await Certificate.find({ fileUrl: /cloudinary\.com/i }).lean();
  for (const c of certs) {
    rawEntries.push({
      collection: "certificates",
      recordId: c._id.toString(),
      fieldPath: "fileUrl",
      title: c.certificateNumber || "Certificate",
      sourceUrl: c.fileUrl,
      publicId: c.publicId || "",
      schemaResourceType: detectResourceTypeFromUrl(c.fileUrl),
      dbFileSize: null,
      explicitFormat: "pdf",
      courseId: c.courseId ? c.courseId.toString() : "",
      categoryOrScope: "certificate",
    });
  }

  // 4. Assignment collection (attachments & submissions)
  const assignments = await Assignment.find({}).lean();
  for (const a of assignments) {
    (a.attachments || []).forEach((att, idx) => {
      if (isCloudinaryUrl(att.url)) {
        rawEntries.push({
          collection: "assignments",
          recordId: a._id.toString(),
          fieldPath: `attachments[${idx}].url`,
          title: a.title || "Assignment Attachment",
          sourceUrl: att.url,
          publicId: att.publicId || "",
          schemaResourceType: detectResourceTypeFromUrl(att.url),
          dbFileSize: null,
          explicitFormat: "",
          courseId: a.courseId ? a.courseId.toString() : "",
          categoryOrScope: "assignment_attachment",
        });
      }
    });
    (a.submissions || []).forEach((sub, idx) => {
      if (isCloudinaryUrl(sub.fileUrl)) {
        rawEntries.push({
          collection: "assignments",
          recordId: a._id.toString(),
          fieldPath: `submissions[${idx}].fileUrl`,
          title: `${a.title || "Assignment"} Submission`,
          sourceUrl: sub.fileUrl,
          publicId: "",
          schemaResourceType: detectResourceTypeFromUrl(sub.fileUrl),
          dbFileSize: null,
          explicitFormat: "",
          courseId: a.courseId ? a.courseId.toString() : "",
          categoryOrScope: "student_submission",
        });
      }
    });
  }

  // 5. Session collection
  const sessions = await Session.find({}).lean();
  for (const s of sessions) {
    if (isCloudinaryUrl(s.materialUrl)) {
      rawEntries.push({
        collection: "sessions",
        recordId: s._id.toString(),
        fieldPath: "materialUrl",
        title: s.title || "Session Material",
        sourceUrl: s.materialUrl,
        publicId: s.materialPublicId || "",
        schemaResourceType: detectResourceTypeFromUrl(s.materialUrl),
        dbFileSize: null,
        explicitFormat: "",
        courseId: s.courseId ? s.courseId.toString() : "",
        categoryOrScope: "session_material",
      });
    }
    (s.materials || s.attachments || []).forEach((m, idx) => {
      if (isCloudinaryUrl(m.url)) {
        rawEntries.push({
          collection: "sessions",
          recordId: s._id.toString(),
          fieldPath: `materials[${idx}].url`,
          title: s.title || "Session Item",
          sourceUrl: m.url,
          publicId: m.publicId || "",
          schemaResourceType: detectResourceTypeFromUrl(m.url),
          dbFileSize: null,
          explicitFormat: "",
          courseId: s.courseId ? s.courseId.toString() : "",
          categoryOrScope: "session_item",
        });
      }
    });
  }

  // 6. Course collection (modules/lessons)
  const courses = await Course.find({}).lean();
  for (const c of courses) {
    (c.modules || []).forEach((mod, mIdx) => {
      (mod.lessons || []).forEach((les, lIdx) => {
        if (isCloudinaryUrl(les.contentUrl)) {
          rawEntries.push({
            collection: "courses",
            recordId: c._id.toString(),
            fieldPath: `modules[${mIdx}].lessons[${lIdx}].contentUrl`,
            title: les.title || c.title || "Course Lesson",
            sourceUrl: les.contentUrl,
            publicId: "",
            schemaResourceType: detectResourceTypeFromUrl(les.contentUrl),
            dbFileSize: null,
            explicitFormat: les.contentType || "",
            courseId: c._id.toString(),
            categoryOrScope: "course_lesson",
          });
        }
      });
    });
  }

    // 7. VideoLecture collection (notes/resources)
  const lectures = await VideoLecture.find({}).lean();
  for (const v of lectures) {
    (v.resources || v.attachments || v.notes || []).forEach((item, idx) => {
      if (isCloudinaryUrl(item.url)) {
        rawEntries.push({
          collection: "videolectures",
          recordId: v._id.toString(),
          fieldPath: `resources[${idx}].url`,
          title: v.title || "Video Lecture Resource",
          sourceUrl: item.url,
          publicId: "",
          schemaResourceType: detectResourceTypeFromUrl(item.url),
          dbFileSize: null,
          explicitFormat: item.type || "pdf",
          courseId: v.courseId ? v.courseId.toString() : "",
          categoryOrScope: "video_lecture_resource",
        });
      }
    });
  }

  console.log(`Total Cloudinary URLs found across all collections: ${rawEntries.length}`);
  console.log("Checking accessibility, sizes, duplicates, and PDF formats...\n");

  const seenUrls = new Set();
  const inventory = [];

  for (let i = 0; i < rawEntries.length; i++) {
    const item = rawEntries[i];
    const isDuplicate = seenUrls.has(item.sourceUrl);
    seenUrls.add(item.sourceUrl);

    const check = await checkUrlAccessibility(item.sourceUrl);
    const pdfMatch = isLikelyPdf(item.sourceUrl, item.explicitFormat, check.remoteContentType);
    const finalSize = item.dbFileSize || check.remoteSize || 0;

    let auditStatus = "ELIGIBLE_PDF";
    if (!pdfMatch) auditStatus = "NON_PDF_SKIP";
    else if (!check.accessible) auditStatus = "BROKEN_OR_INACCESSIBLE";
    else if (isDuplicate) auditStatus = "DUPLICATE_URL";

    inventory.push({
      ...item,
      isPdf: pdfMatch,
      isDuplicate,
      accessible: check.accessible,
      httpStatus: check.httpStatus,
      remoteContentType: check.remoteContentType,
      sizeBytes: finalSize,
      auditStatus,
      error: check.error || "",
    });
  }

  // Summary calculations
  const eligible = inventory.filter((x) => x.auditStatus === "ELIGIBLE_PDF");
  const broken = inventory.filter((x) => x.auditStatus === "BROKEN_OR_INACCESSIBLE");
  const duplicates = inventory.filter((x) => x.auditStatus === "DUPLICATE_URL");
  const nonPdf = inventory.filter((x) => x.auditStatus === "NON_PDF_SKIP");
  const totalBytes = eligible.reduce((sum, x) => sum + (x.sizeBytes || 0), 0);

  const summary = {
    generatedAt: new Date().toISOString(),
    totalCloudinaryReferences: inventory.length,
    eligiblePdfCount: eligible.length,
    eligibleTotalSizeBytes: totalBytes,
    eligibleTotalSizeMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
    brokenOrInaccessibleCount: broken.length,
    duplicateUrlCount: duplicates.length,
    nonPdfSkippedCount: nonPdf.length,
  };

  // Write JSON report
  const jsonPath = path.join(__dirname, "audit-inventory.json");
  fs.writeFileSync(jsonPath, JSON.stringify({ summary, brokenFiles: broken, inventory }, null, 2));

  // Write CSV report
  const csvPath = path.join(__dirname, "audit-inventory.csv");
  const headers = [
    "collection",
    "recordId",
    "fieldPath",
    "title",
    "auditStatus",
    "schemaResourceType",
    "sizeBytes",
    "httpStatus",
    "courseId",
    "sourceUrl",
    "error",
  ];
  const csvRows = [
    headers.join(","),
    ...inventory.map((row) =>
      headers
        .map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`)
        .join(",")
    ),
  ];
  fs.writeFileSync(csvPath, csvRows.join("\n"));

  console.log("=== TASK 02 AUDIT SUMMARY ===");
  console.table(summary);
  console.log(`JSON Report saved to: ${jsonPath}`);
  console.log(`CSV Report saved to:  ${csvPath}`);

  await mongoose.disconnect();
}

runAudit().catch((err) => {
  console.error("Audit failed:", err);
  process.exit(1);
});
