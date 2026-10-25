const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true, index: true },
    name:     { type: String, required: [true, 'Name is required'], trim: true },
    email:    { type: String, required: [true, 'Email is required'], lowercase: true, trim: true },
    password: { type: String, required: [true, 'Password is required'], minlength: 6, select: false },
    role: {
      type: String,
      enum: ['admin', 'teacher', 'student'],
      default: 'student',
    },
    avatar:       { type: String },
    phone:        { type: String },
    whatsappNumber: { type: String, trim: true },
    district:     { type: String, trim: true },
    degreeQualification: { type: String, trim: true },
    workExperience: { 
      type: String, 
      trim: true, 
      default: 'No Experience' 
    },
    currentJobTitle: { type: String, trim: true, default: 'N/A' },
    bio:          { type: String },
    isActive:     { type: Boolean, default: true },
    isApproved:   { type: Boolean, default: true },
    isVerified:   { type: Boolean, default: false },
    verificationCode: { type: String },
    verificationCodeExpires: { type: Date },
    refreshToken: { type: String, default: null }, // Store hashed refresh token
    lastLogin:    { type: Date },

    // ── Academic Profile (for students) ──────────────────────────────────────────
    programId:          { type: require('mongoose').Schema.Types.ObjectId, ref: 'Program', default: null }, // Degree/Program enrolled in
    enrolledPrograms:   [{ type: require('mongoose').Schema.Types.ObjectId, ref: 'Program' }], // Multi-program enrollments
    requestedProgramId: { type: require('mongoose').Schema.Types.ObjectId, ref: 'Program', default: null }, // Program requested upon registration
    majorId:            { type: require('mongoose').Schema.Types.ObjectId, ref: 'Major',   default: null }, // Major/Specialization
    rollNumber:         { type: String, trim: true },  // Student roll number / reg. number
  },
  { timestamps: true }
);

// Compound unique index: email must be unique per tenant
userSchema.index({ tenantId: 1, email: 1 }, { unique: true });

// ── Hash password before save ──────────────────────────────────────────────────
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// ── Instance method: compare password ─────────────────────────────────────────
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
