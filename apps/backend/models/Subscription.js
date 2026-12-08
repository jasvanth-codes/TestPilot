const mongoose = require('mongoose');

const subscriptionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  plan: {
    type: String,
    enum: ['Free', 'Pro'],
    default: 'Free'
  },
  billingStatus: {
    type: String,
    enum: ['active', 'trialing', 'past_due', 'canceled'],
    default: 'active'
  },
  billingCycle: {
    type: String,
    enum: ['monthly', 'annual'],
    default: 'monthly'
  },
  paymentProvider: { type: String, default: 'sandbox_ready' },
  providerCustomerId: { type: String, default: '' },
  providerSubscriptionId: { type: String, default: '' },
  currentPeriodStart: { type: Date, default: () => new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
  currentPeriodEnd: { type: Date, default: () => new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1) }
}, { timestamps: true });

module.exports = mongoose.model('Subscription', subscriptionSchema);
