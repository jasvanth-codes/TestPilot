const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  actorName: { type: String, required: true },
  actionType: {
    type: String,
    enum: [
      'MEMBER_INVITED',
      'INVITE_ACCEPTED',
      'ROLE_UPDATED',
      'MEMBER_REMOVED',
      'ISSUE_ASSIGNED',
      'COMMENT_ADDED'
    ],
    required: true
  },
  summary: { type: String, required: true }
}, { timestamps: true });

activityLogSchema.index({ projectId: 1, createdAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
