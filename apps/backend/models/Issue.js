const mongoose = require('mongoose');

const issueSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  latestRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'TestRun', required: true },
  checkKey: { type: String, required: true },
  title: { type: String, required: true },
  severity: {
    type: String,
    enum: ['Critical', 'High', 'Medium', 'Low', 'Informational'],
    required: true
  },
  status: { type: String, enum: ['Open', 'Resolved'], default: 'Open' },
  description: { type: String, required: true },
  evidence: { type: String, default: '' },
  recommendation: { type: String, default: '' },
  screenshotFile: { type: String, default: null },
  occurrences: { type: Number, default: 1 },
  lastDetectedAt: { type: Date, default: Date.now }
}, { timestamps: true });

issueSchema.index({ projectId: 1, checkKey: 1 }, { unique: true });

module.exports = mongoose.model('Issue', issueSchema);
