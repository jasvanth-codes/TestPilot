const { getOrCreateSubscription, getUsageAndLimits } = require('../services/subscriptionService');

exports.getSubscriptionOverview = async (req, res, next) => {
  try {
    const data = await getUsageAndLimits(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
};

exports.changeSubscriptionPlan = async (req, res, next) => {
  try {
    const { plan, billingCycle = 'monthly' } = req.body;
    if (!['Free', 'Pro'].includes(plan)) {
      return res.status(400).json({ message: 'Plan must be Free or Pro.' });
    }
    if (!['monthly', 'annual'].includes(billingCycle)) {
      return res.status(400).json({ message: 'Billing cycle must be monthly or annual.' });
    }

    const sub = await getOrCreateSubscription(req.user.id);
    sub.plan = plan;
    sub.billingCycle = billingCycle;
    sub.billingStatus = 'active';
    await sub.save();

    const updated = await getUsageAndLimits(req.user.id);
    res.json({
      message: `Subscription updated to ${plan} (${billingCycle}).`,
      ...updated
    });
  } catch (err) {
    next(err);
  }
};
