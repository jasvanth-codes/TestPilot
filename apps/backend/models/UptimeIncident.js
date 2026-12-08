const mongoose = require('mongoose');

const uptimeIncidentSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  status: {
    type: String,
    enum: ['Open', 'Resolved'],
    default: 'Open'
  },
  incidentType: {
    type: String,
    enum: ['DOWN', 'DEGRADED'],
    default: 'DOWN'
  },
  reason: { type: String, required: true },
  startedAt: { type: Date, default: Date.now },
  resolvedAt: { type: Date, default: null },
  durationSeconds: { type: Number, default: 0 }
}, { timestamps: true });

uptimeIncidentSchema.index({ projectId: 1, startedAt: -1 });

module.exports = mongoose.model('UptimeIncident', uptimeIncidentSchema);
