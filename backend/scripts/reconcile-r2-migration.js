require("dotenv").config();
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { S3Client, HeadObjectCommand, ListObjectsV2Command } = require("@aws-sdk/client-s3");

const Document = require("../modules/documents/models/document.model");
const LmsDocument = require("../modules/lms/models/lmsDocument.model");

const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;
const R2_BUCKET = process.env.R2_BUCKET_NAME || "lms-media";

const r2Client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

async function listAllR2Keys() {
  const keysMap = new Map();
  let continuationToken = undefined;

  do {
    const res = await r2Client.send(
      new ListObjectsV2Command({
        Bucket: R2_BUCKET,
        ContinuationToken: continuationToken,
      })
    );
    for (const obj of res.Contents || []) {
      keysMap.set(obj.Key, {
        size: obj.Size,
        lastModified: obj.LastModified,
      });
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);

  return keysMap;
}

async function runReconciliation() {
  if (!MONGO_URI) {
    console.error("Error: MONGO_URI not found in .env");
    process.exit(1);
  }

  console.log("=== TASK 09 FINAL RECONCILIATION REPORT GENERATOR ===\n");
  await mongoose.connect(MONGO_URI);

  // Load Task 02 audit inventory if available
  const auditPath = path.join(__dirname, "audit-inventory.json");
  const auditData = fs.existsSync(auditPath)
    ? JSON.parse(fs.readFileSync(auditPath, "utf8"))
    : null;

  // Fetch all R2 objects in bucket
  const r2Objects = await listAllR2Keys();

  const [lmsDocs, generalDocs] = await Promise.all([
    LmsDocument.find({}).lean(),
    Document.find({}).lean(),
  ]);

  const allDbRecords = [
    ...lmsDocs.map((d) => ({ collection: "lmsdocuments", ...d })),
    ...generalDocs.map((d) => ({ collection: "documents", ...d })),
  ];

  const reconciled = [];
  const discrepancies = [];
  const referencedR2Keys = new Set();

  for (const rec of allDbRecords) {
    const idStr = rec._id.toString();
    const provider = rec.storage?.provider || "legacy_cloudinary";
    const r2Key = rec.storage?.key || "";
    const legacyUrlPreserved = Boolean(rec.fileUrl);

    if (provider === "r2") {
      referencedR2Keys.add(r2Key);
      const r2Meta = r2Objects.get(r2Key);
      const existsInR2 = Boolean(r2Meta);
      const expectedSize = rec.storage?.size || rec.fileSize || 0;
      const actualR2Size = r2Meta ? r2Meta.size : 0;
      const sizeMatches = existsInR2 && (expectedSize === 0 || expectedSize === actualR2Size);

      const row = {
        collection: rec.collection,
        recordId: idStr,
        title: rec.title || "",
        provider,
        r2Key,
        existsInR2,
        expectedSize,
        actualR2Size,
        sizeMatches,
        legacyUrlPreserved,
        status: existsInR2 && sizeMatches ? "VERIFIED_OK" : "DISCREPANCY",
      };
      reconciled.push(row);

      if (row.status === "DISCREPANCY") {
        discrepancies.push(row);
      }
    } else {
      // Still on Cloudinary (unmigrated or non-PDF)
      reconciled.push({
        collection: rec.collection,
        recordId: idStr,
        title: rec.title || "",
        provider,
        r2Key: "",
        existsInR2: false,
        expectedSize: rec.fileSize || 0,
        actualR2Size: 0,
        sizeMatches: false,
        legacyUrlPreserved,
        status: "UNMIGRATED_LEGACY",
      });
    }
  }

  // Check for any orphaned R2 objects not linked in MongoDB
  const orphanedR2Objects = [];
  for (const [key, meta] of r2Objects.entries()) {
    if (!referencedR2Keys.has(key)) {
      orphanedR2Objects.push({ key, ...meta });
    }
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    auditedEligibleCount: auditData?.summary?.eligiblePdfCount ?? "N/A",
    totalMongoRecords: allDbRecords.length,
    verifiedR2Records: reconciled.filter((r) => r.status === "VERIFIED_OK").length,
    unmigratedLegacyRecords: reconciled.filter((r) => r.status === "UNMIGRATED_LEGACY").length,
    discrepanciesCount: discrepancies.length,
    totalObjectsInR2Bucket: r2Objects.size,
    orphanedR2ObjectsCount: orphanedR2Objects.length,
  };

  const reportPath = path.join(__dirname, "final-reconciliation-report.json");
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ summary, discrepancies, orphanedR2Objects, records: reconciled }, null, 2)
  );

  console.table(summary);
  console.log(`Final Reconciliation Report saved to: ${reportPath}`);

  await mongoose.disconnect();
}

runReconciliation().catch((err) => {
  console.error("Reconciliation failed:", err);
  process.exit(1);
});
