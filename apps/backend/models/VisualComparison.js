const mongoose = require('mongoose');

const viewportDiffSchema = new mongoose.Schema({
  status: { type: String, enum: ['PASS', 'DIFF_DETECTED', 'NO_BASELINE'], default: 'NO_BASELINE' },
  diffPercent: { type: Number, default: 0 },
  thresholdPercent: { type: Number, default: 1.0 },
  changedPixels: { type: Number, default: 0 },
  totalPixels: { type: Number, default: 0 },
  baselineFile: { type: String, default: null },
  currentFile: { type: String, default: null },
  diffFile: { type: String, default: null },
  changedRegionsCount: { type: Number, default: 0 },
  note: { type: String, default: '' }
}, { _id: false });

const visualComparisonSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  testRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'TestRun', required: true },
  overallVisualStatus: {
    type: String,
    enum: ['PASS', 'DIFF_DETECTED', 'BASELINE_INITIALIZED'],
    required: true
  },
  desktop: viewportDiffSchema,
  mobile: viewportDiffSchema
}, { timestamps: true });

visualComparisonSchema.index({ projectId: 1, createdAt: -1 });

module.exports = mongoose.model('VisualComparison', visualComparisonSchema);
