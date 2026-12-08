const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  url: { type: String, required: true, trim: true },
  schedule: {
    type: String,
    enum: ['off', 'hourly', 'daily'],
    default: 'off'
  },
  latestStatus: {
    type: String,
    enum: ['NEVER_RUN', 'RUNNING', 'PASS', 'WARNING', 'FAIL', 'ERROR'],
    default: 'NEVER_RUN'
  },
  lastTestedAt: { type: Date, default: null },
  latestSummary: {
    passed: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    warnings: { type: Number, default: 0 },
    info: { type: Number, default: 0 },
    total: { type: Number, default: 0 }
  }
}, { timestamps: true });

module.exports = mongoose.model('Project', projectSchema);
