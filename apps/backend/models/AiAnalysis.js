const mongoose = require('mongoose');

const aiAnalysisSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
  issueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', default: null },
  checkKey: { type: String, default: 'custom' },
  issueTitle: { type: String, required: true },
  sanitizedEvidence: { type: String, default: '' },
  providerUsed: { type: String, required: true },
  isFallback: { type: Boolean, default: false },
  suggestedSeverity: {
    type: String,
    enum: ['Critical', 'High', 'Medium', 'Low'],
    default: 'Medium'
  },
  shortSummary: { type: String, required: true },
  plainEnglishExplanation: { type: String, required: true },
  possibleRootCauses: [{ type: String }],
  practicalSolutions: [{ type: String }],
  debuggingSteps: [{ type: String }],
  disclaimer: {
    type: String,
    default: 'AI-generated diagnostic suggestion. Verify in a staging environment before applying production changes.'
  }
}, { timestamps: true });

aiAnalysisSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('AiAnalysis', aiAnalysisSchema);
