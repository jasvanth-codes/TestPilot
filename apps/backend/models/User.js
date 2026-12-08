const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  isDemo: { type: Boolean, default: false },
  isEmailVerified: { type: Boolean, default: false },
  emailVerifyTokenHash: { type: String, default: null },
  emailVerifyExpires: { type: Date, default: null },
  resetPasswordTokenHash: { type: String, default: null },
  resetPasswordExpires: { type: Date, default: null },
  notificationPreferences: {
    enabled: { type: Boolean, default: true },
    alertEmail: { type: String, default: '' },
    onWebsiteDown: { type: Boolean, default: true },
    onWebsiteRecovery: { type: Boolean, default: true },
    onCriticalIssue: { type: Boolean, default: true },
    onRepeatedIssue: { type: Boolean, default: true },
    onScheduledFailure: { type: Boolean, default: true },
    cooldownMinutes: { type: Number, default: 60, min: 5, max: 1440 }
  }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
