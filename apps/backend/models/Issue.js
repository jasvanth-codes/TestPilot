const mongoose = require('mongoose');

const assignmentHistorySchema = new mongoose.Schema({
  assignedToEmail: { type: String, default: 'Unassigned' },
  assignedToName: { type: String, default: 'Unassigned' },
  assignedByName: { type: String, required: true },
  assignedAt: { type: Date, default: Date.now }
}, { _id: false });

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
  lastDetectedAt: { type: Date, default: Date.now },
  assignedTo: {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, default: '' },
    email: { type: String, default: '' }
  },
  assignmentHistory: [assignmentHistorySchema]
}, { timestamps: true });

issueSchema.index({ projectId: 1, checkKey: 1 }, { unique: true });

module.exports = mongoose.model('Issue', issueSchema);
