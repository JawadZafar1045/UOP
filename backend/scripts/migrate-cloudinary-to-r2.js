require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");
const pLimit = require("p-limit");
const {
  S3Client,
  HeadObjectCommand,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const { Upload } = require("@aws-sdk/lib-storage");
const { Readable, PassThrough } = require("stream");

const Document = require("../modules/documents/models/document.model");
const LmsDocument = require("../modules/lms/models/lmsDocument.model");
const cloudinary = require("../config/cloudinary");

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
const R2_BUCKET = process.env.R2_BUCKET_NAME || "lms-media";

// Explicit Cloudinary hostname allowlist (Task 07 requirement)
const ALLOWED_CLOUDINARY_HOSTS = new Set(["res.cloudinary.com"]);

// CLI Options: --dry-run, --limit=10, --concurrency=3, --retries=3, --collection=all|lmsdocuments|documents
const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const getNumericArg = (prefix, fallback) => {
  const found = args.find((a) => a.startsWith(prefix));
  if (!found) return fallback;
  const val = parseInt(found.split("=")[1], 10);
  return Number.isFinite(val) && val > 0 ? val : fallback;
};
const LIMIT = getNumericArg("--limit=", null);
const CONCURRENCY = getNumericArg("--concurrency=", 3);
const MAX_RETRIES = getNumericArg("--retries=", 3);
const colArg = args.find((a) => a.startsWith("--collection="));
const TARGET_COLLECTION = colArg ? colArg.split("=")[1].toLowerCase() : "all";

const r2Client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

function validateCloudinarySourceUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new Error("Missing source URL.");
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Malformed source URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error(`Disallowed protocol: ${parsed.protocol}`);
  }
  if (!ALLOWED_CLOUDINARY_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Hostname not in Cloudinary allowlist: ${parsed.hostname}`);
  }
  return parsed.toString();
}

function isPdfRecord(doc) {
  const url = (doc.fileUrl || "").toLowerCase();
  const type = (doc.fileType || "").toLowerCase();
  const mime = (doc.mimeType || "").toLowerCase();
  return (
    url.endsWith(".pdf") ||
    url.includes(".pdf?") ||
    type === "pdf" ||
    mime === "application/pdf"
  );
}

/**
 * Download source PDF stream from Cloudinary (supports 'raw' and 'image' resource types + signed fallback).
 */
async function openCloudinaryDownloadStream(doc) {
  const safeUrl = validateCloudinarySourceUrl(doc.fileUrl);
  let res = await fetch(safeUrl);

  // Fallback for restricted/authenticated Cloudinary assets
  if (!res.ok && doc.publicId) {
    const primaryType =
      doc.resourceType && doc.resourceType !== "auto"
        ? doc.resourceType
        : safeUrl.includes("/raw/")
        ? "raw"
        : "image";
    const fallbackType = primaryType === "raw" ? "image" : "raw";

    for (const rType of [primaryType, fallbackType]) {
      let pubId = doc.publicId;
      if (rType !== "raw" && pubId.toLowerCase().endsWith(".pdf")) {
        pubId = pubId.slice(0, -4);
      }
      const signedUrl = cloudinary.utils.private_download_url(pubId, "", {
        resource_type: rType,
        type: "upload",
        expires_at: Math.floor(Date.now() / 1000) + 600,
      });
      res = await fetch(signedUrl);
      if (res.ok && res.body) break;
    }
  }

  if (!res.ok || !res.body) {
    throw new Error(`Cloudinary download failed (HTTP ${res.status})`);
  }

  return Readable.fromWeb(res.body);
}

/**
 * Stream PDF to R2 while computing source SHA-256 & byte length in-flight,
 * then verify R2 object existence, ContentLength, and SHA-256 checksum.
 */
async function streamUploadAndVerify(sourceNodeStream, r2Key) {
  const hash = crypto.createHash("sha256");
  let sourceBytes = 0;
  const passThrough = new PassThrough();

  sourceNodeStream.on("data", (chunk) => {
    sourceBytes += chunk.length;
    hash.update(chunk);
  });
  sourceNodeStream.on("error", (err) => passThrough.destroy(err));
  sourceNodeStream.pipe(passThrough);

  const uploader = new Upload({
    client: r2Client,
    params: {
      Bucket: R2_BUCKET,
      Key: r2Key,
      Body: passThrough,
      ContentType: "application/pdf",
    },
    queueSize: 2,
    partSize: 5 * 1024 * 1024,
  });

  await uploader.done();
  const sourceSha256 = hash.digest("hex");

  if (sourceBytes <= 0) {
    throw new Error("Source stream was 0 bytes.");
  }

  // 1. Verify existence & ContentLength via HeadObject
  const head = await r2Client.send(
    new HeadObjectCommand({
      Bucket: R2_BUCKET,
      Key: r2Key,
    })
  );

  if (!head.ContentLength || head.ContentLength !== sourceBytes) {
    throw new Error(
      `ContentLength mismatch: source=${sourceBytes}, r2=${head.ContentLength}`
    );
  }

  // 2. Verify SHA-256 checksum by streaming back from R2
  const getObj = await r2Client.send(
    new GetObjectCommand({
      Bucket: R2_BUCKET,
      Key: r2Key,
    })
  );
  const verifyHash = crypto.createHash("sha256");
  for await (const chunk of getObj.Body) {
    verifyHash.update(chunk);
  }
  const r2Sha256 = verifyHash.digest("hex");

  if (r2Sha256 !== sourceSha256) {
    throw new Error(
      `SHA-256 mismatch: source=${sourceSha256}, r2=${r2Sha256}`
    );
  }

  return { verifiedBytes: head.ContentLength, sha256: r2Sha256 };
}

async function withRetries(fn, maxRetries, label) {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delayMs = attempt * 1000;
        console.warn(
          `[RETRY ${attempt}/${maxRetries}] ${label}: ${err.message} (waiting ${delayMs}ms)`
        );
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastError;
}

async function processCollection({
  Model,
  collectionName,
  buildDeterministicKey,
  maxItems,
}) {
  // Query only unmigrated records (resumable & idempotent)
  const query = {
    fileUrl: { $exists: true, $ne: null },
    "storage.provider": { $ne: "r2" },
  };

  const cursor = Model.find(query).sort({ createdAt: 1 }).lean().cursor();
  const limitConcurrency = pLimit(CONCURRENCY);

  const tasks = [];
  const results = [];
  let queuedCount = 0;

  for await (const doc of cursor) {
    if (maxItems !== null && queuedCount >= maxItems) break;

    const recordId = doc._id.toString();

    if (!isPdfRecord(doc)) {
      results.push({
        collection: collectionName,
        recordId,
        title: doc.title || "",
        status: "SKIPPED_NON_PDF",
        sourceUrl: doc.fileUrl || "",
        r2Key: "",
        verifiedBytes: 0,
        sha256: "",
        error: "",
      });
      continue;
    }

    queuedCount++;
    const deterministicKey = buildDeterministicKey(doc);

    if (DRY_RUN) {
      try {
        validateCloudinarySourceUrl(doc.fileUrl);
        results.push({
          collection: collectionName,
          recordId,
          title: doc.title || "",
          status: "DRY_RUN_WOULD_MIGRATE",
          sourceUrl: doc.fileUrl,
          r2Key: deterministicKey,
          verifiedBytes: doc.fileSize || 0,
          sha256: "",
          error: "",
        });
      } catch (valErr) {
        results.push({
          collection: collectionName,
          recordId,
          title: doc.title || "",
          status: "FAILED_VALIDATION",
          sourceUrl: doc.fileUrl || "",
          r2Key: deterministicKey,
          verifiedBytes: 0,
          sha256: "",
          error: valErr.message,
        });
      }
      continue;
    }

    tasks.push(
      limitConcurrency(async () => {
        try {
          const { verifiedBytes, sha256 } = await withRetries(
            async () => {
              const downloadStream = await openCloudinaryDownloadStream(doc);
              return streamUploadAndVerify(downloadStream, deterministicKey);
            },
            MAX_RETRIES,
            `${collectionName}/${recordId}`
          );

          // Update MongoDB ONLY after upload + ContentLength + SHA-256 verification
          // Legacy fileUrl and publicId remain completely untouched!
          await Model.updateOne(
            { _id: doc._id },
            {
              $set: {
                storage: {
                  provider: "r2",
                  bucket: R2_BUCKET,
                  key: deterministicKey,
                  contentType: "application/pdf",
                  size: verifiedBytes,
                },
              },
            }
          );

          console.log(
            `[MIGRATED] ${collectionName}/${recordId} -> ${deterministicKey} (${verifiedBytes} bytes, sha256=${sha256.slice(0, 12)}...)`
          );
          results.push({
            collection: collectionName,
            recordId,
            title: doc.title || "",
            status: "MIGRATED",
            sourceUrl: doc.fileUrl,
            r2Key: deterministicKey,
            verifiedBytes,
            sha256,
            error: "",
          });
        } catch (err) {
          console.error(
            `[FAILED]   ${collectionName}/${recordId}: ${err.message}`
          );
          results.push({
            collection: collectionName,
            recordId,
            title: doc.title || "",
            status: "FAILED",
            sourceUrl: doc.fileUrl || "",
            r2Key: deterministicKey,
            verifiedBytes: 0,
            sha256: "",
            error: err.message,
            });
            }
            })
            );
            }
            await Promise.all(tasks);
            return results;
            }
            async function runMigration() {
            if (!MONGO_URI) {
            console.error("Error: MONGO_URI not found in .env");
            process.exit(1);
            }
            console.log("=== TASK 07 CLOUDINARY -> R2 MIGRATION UTILITY ===");
            console.log(
            `Mode: ${DRY_RUN ? "DRY-RUN (No writes)" : "LIVE MIGRATION"} | Limit: ${LIMIT || "ALL"} | Concurrency: ${CONCURRENCY} | Retries: ${MAX_RETRIES} | Collection: ${TARGET_COLLECTION}\n`
            );
            await mongoose.connect(MONGO_URI);
            const allResults = [];
            let remaining = LIMIT;
            if (TARGET_COLLECTION === "all" || TARGET_COLLECTION === "lmsdocuments") {
            const lmsRes = await processCollection({
            Model: LmsDocument,
            collectionName: "lmsdocuments",
            buildDeterministicKey: (doc) =>
            `notes/${doc.courseId || "general"}/${doc._id}.pdf`,
            maxItems: remaining,
            });
            allResults.push(...lmsRes);
            if (remaining !== null) {
            const processed = lmsRes.filter(
            (r) => r.status !== "SKIPPED_NON_PDF"
            ).length;
            remaining = Math.max(0, remaining - processed);
            }
            }
            if (
            (TARGET_COLLECTION === "all" || TARGET_COLLECTION === "documents") &&
            (remaining === null || remaining > 0)
            ) {
            const docRes = await processCollection({
            Model: Document,
            collectionName: "documents",
            buildDeterministicKey: (doc) =>
            `documents/${doc.tenantId || "default"}/${doc._id}.pdf`,
            maxItems: remaining,
            });
            allResults.push(...docRes);
            }
            const failedRecords = allResults.filter((r) =>
            r.status.startsWith("FAILED")
            );
            const summary = {
            timestamp: new Date().toISOString(),
            dryRun: DRY_RUN,
            totalEvaluated: allResults.length,
            migrated: allResults.filter((r) => r.status === "MIGRATED").length,
            wouldMigrateDryRun: allResults.filter(
            (r) => r.status === "DRY_RUN_WOULD_MIGRATE"
            ).length,
            skippedNonPdf: allResults.filter((r) => r.status === "SKIPPED_NON_PDF")
            .length,
            failed: failedRecords.length,
            };
            const reportFile = DRY_RUN
            ? "migration-dryrun-report.json"
            : "migration-report.json";
            const reportPath = path.join(__dirname, reportFile);
            fs.writeFileSync(
            reportPath,
            JSON.stringify({ summary, results: allResults }, null, 2)
            );
            const failedReportPath = path.join(__dirname, "migration-failed-report.json");
            fs.writeFileSync(
            failedReportPath,
            JSON.stringify({ generatedAt: summary.timestamp, failedRecords }, null, 2)
            );
            console.log("\n=== MIGRATION SUMMARY ===");
            console.table(summary);
            console.log(`Full Report:   ${reportPath}`);
            console.log(`Failed Report: ${failedReportPath}`);
            await mongoose.disconnect();
            }
            runMigration().catch((err) => {
            console.error("Migration script error:", err);
            process.exit(1);
            });