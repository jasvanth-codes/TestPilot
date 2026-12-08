const mongoose = require('mongoose');

const uptimeCheckSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  status: {
    type: String,
    enum: ['UP', 'DEGRADED', 'DOWN'],
    required: true
  },
  statusCode: { type: Number, default: null },
  responseTimeMs: { type: Number, default: 0 },
  errorMessage: { type: String, default: '' },
  checkedAt: { type: Date, default: Date.now }
}, { timestamps: false });

uptimeCheckSchema.index({ projectId: 1, checkedAt: -1 });
uptimeCheckSchema.index({ userId: 1, checkedAt: -1 });

module.exports = mongoose.model('UptimeCheck', uptimeCheckSchema);
