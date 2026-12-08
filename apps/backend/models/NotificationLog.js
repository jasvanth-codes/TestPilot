const mongoose = require('mongoose');

const notificationLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', default: null },
  eventType: {
    type: String,
    enum: [
      'WEBSITE_DOWN',
      'WEBSITE_RECOVERY',
      'NEW_CRITICAL_ISSUE',
      'REPEATED_ISSUE',
      'SCHEDULED_FAILURE',
      'TEST_ALERT'
    ],
    required: true
  },
  recipient: { type: String, required: true },
  subject: { type: String, required: true },
  summaryText: { type: String, default: '' },
  htmlBody: { type: String, default: '' },
  dedupeKey: { type: String, required: true },
  deliveryStatus: {
    type: String,
    enum: ['SENT', 'PREVIEW_LOGGED', 'SUPPRESSED_COOLDOWN', 'FAILED'],
    required: true
  },
  errorMessage: { type: String, default: '' },
  sentAt: { type: Date, default: Date.now }
}, { timestamps: false });

notificationLogSchema.index({ userId: 1, sentAt: -1 });
notificationLogSchema.index({ userId: 1, dedupeKey: 1, sentAt: -1 });

module.exports = mongoose.model('NotificationLog', notificationLogSchema);
