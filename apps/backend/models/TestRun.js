const mongoose = require('mongoose');

const checkResultSchema = new mongoose.Schema({
  key: String,
  name: String,
  status: { type: String, enum: ['PASS', 'FAIL', 'WARNING', 'INFO'] },
  description: String,
  evidence: String,
  severity: {
    type: String,
    enum: ['Critical', 'High', 'Medium', 'Low', 'Informational'],
    default: 'Informational'
  },
  recommendation: String
}, { _id: false });

const testRunSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  targetUrl: { type: String, required: true },
  finalUrl: { type: String },
  overallStatus: { type: String, enum: ['PASS', 'WARNING', 'FAIL', 'ERROR'], required: true },
  durationMs: { type: Number, default: 0 },
  summary: {
    passed: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    warnings: { type: Number, default: 0 },
    info: { type: Number, default: 0 },
    total: { type: Number, default: 0 }
  },
  checks: [checkResultSchema],
  desktopScreenshot: { type: String, default: null },
  mobileScreenshot: { type: String, default: null },
  pdfReportFile: { type: String, default: null },
  jsonReportFile: { type: String, default: null },
  comparison: {
    hasPrevious: { type: Boolean, default: false },
    previousRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'TestRun', default: null },
    newlyDetected: [{ key: String, name: String, severity: String, evidence: String }],
    resolved: [{ key: String, name: String, severity: String }],
    unchanged: [{ key: String, name: String, severity: String, evidence: String }]
  },
  limitationsNote: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('TestRun', testRunSchema);
