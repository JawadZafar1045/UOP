const mongoose = require('mongoose');

const LIFECYCLE_STAGES = ['Created', 'Sent', 'Viewed', 'Printed'];

const documentSchema = new mongoose.Schema(
  {
    tenantId:    { type: String, required: true, index: true },
    title:       { type: String, required: [true, 'Document title is required'], trim: true },
    description: { type: String },
    category:    { type: String, enum: ['contract', 'policy', 'invoice', 'report', 'material', 'assignment', 'other'], default: 'other' },

    // ── File Info ────────────────────────────────────────────────────────────────
    // fileUrl:    { type: String, required: true },
    fileUrl:    { type: String },

    // publicId:   { type: String, required: true },  // Cloudinary public ID for deletion
    publicId:   { type: String },
    fileSize:   { type: Number },                  // bytes
    mimeType:   { type: String },
    fileName:   { type: String },
    resourceType: { type: String, enum: ['image', 'raw', 'video', 'auto'], default: 'raw' },

     // ── Provider-neutral storage metadata (R2 / Cloudinary) ──────────────────────
    storage: {
      provider:    { type: String, enum: ['cloudinary', 'r2'] },
      bucket:      { type: String },
      key:         { type: String },
      contentType: { type: String },
      size:        { type: Number },
    },

    // ── Ownership ────────────────────────────────────────────────────────────────
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    // ── LMS Scopes ──────────────────────────────────────────────────────────────
    scope: { 
      type: String, 
      enum: ['institute', 'course', 'student_submission'], 
      default: 'institute' 
    },
    courseId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Course' },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    // ── Lifecycle ────────────────────────────────────────────────────────────────
    lifecycle: {
      type: String,
      enum: LIFECYCLE_STAGES,
      default: 'Created',
    },

    // ── Activity Log (embedded) ──────────────────────────────────────────────────
    activities: [
      {
        event:     { type: String, enum: LIFECYCLE_STAGES },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        timestamp: { type: Date, default: Date.now },
        note:      { type: String },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
