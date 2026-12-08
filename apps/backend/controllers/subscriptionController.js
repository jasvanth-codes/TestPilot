const crypto = require('crypto');
const { getOrCreateSubscription, getUsageAndLimits } = require('../services/subscriptionService');

const PRICING_INR = {
  monthly: 49900, // ₹499.00 in paise
  annual: 479000  // ₹4,790.00 in paise (save 20%)
};

exports.getSubscriptionOverview = async (req, res, next) => {
  try {
    const data = await getUsageAndLimits(req.user.id);
    res.json({
      ...data,
      paymentGateway: process.env.RAZORPAY_KEY_ID ? 'razorpay_live' : 'sandbox'
    });
  } catch (err) {
    next(err);
  }
};

exports.createRazorpayOrder = async (req, res, next) => {
  try {
    const { billingCycle = 'monthly' } = req.body;
    if (!['monthly', 'annual'].includes(billingCycle)) {
      return res.status(400).json({ message: 'Billing cycle must be monthly or annual.' });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const amountPaise = PRICING_INR[billingCycle];

    // If Razorpay keys are not configured yet, return sandbox mode flag cleanly
    if (!keyId || !keySecret) {
      return res.json({
        mode: 'sandbox',
        billingCycle,
        amountPaise,
        currency: 'INR'
      });
    }

    const authHeader = 'Basic ' + Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `tp_${String(req.user.id).slice(-8)}_${Date.now()}`,
        notes: {
          userId: String(req.user.id),
          userEmail: req.user.email,
          plan: 'Pro',
          billingCycle
        }
      })
    });

    const orderData = await rzpRes.json();
    if (!rzpRes.ok || !orderData.id) {
      return res.status(502).json({
        message: orderData?.error?.description || 'Failed to create Razorpay payment order.'
      });
    }

    res.json({
      mode: 'razorpay',
      keyId,
      orderId: orderData.id,
      amount: orderData.amount,
      currency: orderData.currency,
      billingCycle,
      customer: {
        name: req.user.name,
        email: req.user.email
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyRazorpayPayment = async (req, res, next) => {
  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      billingCycle = 'monthly'
    } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ message: 'Incomplete Razorpay payment verification payload.' });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return res.status(500).json({ message: 'Razorpay secret key is not configured on the server.' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ message: 'Invalid payment signature. Upgrade rejected.' });
    }

    const sub = await getOrCreateSubscription(req.user.id);
    sub.plan = 'Pro';
    sub.billingCycle = ['monthly', 'annual'].includes(billingCycle) ? billingCycle : 'monthly';
    sub.billingStatus = 'active';
    sub.lastPaymentId = razorpay_payment_id;
    sub.lastOrderId = razorpay_order_id;
    await sub.save();

    const updated = await getUsageAndLimits(req.user.id);
    res.json({
      message: `Payment verified (${razorpay_payment_id})! Pro Agency plan activated.`,
      ...updated
    });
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

    // Block direct unpaid Pro upgrades when live Razorpay keys are active
    if (plan === 'Pro' && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
      return res.status(402).json({
        message: 'Live billing is enabled. Complete Razorpay checkout to activate Pro.'
      });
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
