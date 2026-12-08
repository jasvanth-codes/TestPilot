const mongoose = require('mongoose');

const projectMemberSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  invitedEmail: { type: String, required: true, lowercase: true, trim: true },
  memberName: { type: String, default: '' },
  role: {
    type: String,
    enum: ['Owner', 'Admin', 'Member', 'Viewer'],
    default: 'Member'
  },
  status: {
    type: String,
    enum: ['Active', 'Pending'],
    default: 'Active'
  },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

projectMemberSchema.index({ projectId: 1, invitedEmail: 1 }, { unique: true });

module.exports = mongoose.model('ProjectMember', projectMemberSchema);
