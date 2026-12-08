const mongoose = require('mongoose');

const visualBaselineSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, unique: true },
  desktopBaselineFile: { type: String, default: null },
  mobileBaselineFile: { type: String, default: null },
  thresholdPercent: { type: Number, default: 1.0, min: 0, max: 50 },
  maskSelectors: [{ type: String }],
  approvedFromRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'TestRun', default: null },
  approvedAt: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('VisualBaseline', visualBaselineSchema);
