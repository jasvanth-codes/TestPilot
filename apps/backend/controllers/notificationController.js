const User = require('../models/User');
const NotificationLog = require('../models/NotificationLog');
const { dispatchAlert } = require('../services/emailService');

exports.getNotificationSettings = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('email name notificationPreferences').lean();
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const smtpConfigured = Boolean(
      process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
    );

    res.json({
      smtpConfigured,
      accountEmail: user.email,
      preferences: {
        enabled: true,
        alertEmail: user.email,
        onWebsiteDown: true,
        onWebsiteRecovery: true,
        onCriticalIssue: true,
        onRepeatedIssue: true,
        onScheduledFailure: true,
        cooldownMinutes: 60,
        ...(user.notificationPreferences || {})
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.updateNotificationSettings = async (req, res, next) => {
  try {
    const {
      enabled,
      alertEmail,
      onWebsiteDown,
      onWebsiteRecovery,
      onCriticalIssue,
      onRepeatedIssue,
      onScheduledFailure,
      cooldownMinutes
    } = req.body;

    const cooldown = Number(cooldownMinutes ?? 60);
    if (Number.isNaN(cooldown) || cooldown < 5 || cooldown > 1440) {
      return res.status(400).json({ message: 'Cooldown must be between 5 and 1440 minutes.' });
    }

    if (alertEmail && typeof alertEmail === 'string' && alertEmail.trim()) {
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(alertEmail.trim());
      if (!validEmail) {
        return res.status(400).json({ message: 'Please enter a valid alert email address.' });
      }
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.notificationPreferences = {
      enabled: Boolean(enabled),
      alertEmail: (alertEmail || user.email).trim().toLowerCase(),
      onWebsiteDown: Boolean(onWebsiteDown),
      onWebsiteRecovery: Boolean(onWebsiteRecovery),
      onCriticalIssue: Boolean(onCriticalIssue),
      onRepeatedIssue: Boolean(onRepeatedIssue),
      onScheduledFailure: Boolean(onScheduledFailure),
      cooldownMinutes: cooldown
    };

    await user.save();
    res.json({ preferences: user.notificationPreferences });
  } catch (err) {
    next(err);
  }
};

exports.getNotificationHistory = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(50, Math.max(10, parseInt(req.query.limit || '20', 10)));
    const skip = (page - 1) * limit;

    const filter = { userId: req.user.id };
    if (req.query.eventType) {
      filter.eventType = req.query.eventType;
    }

    const [total, logs] = await Promise.all([
      NotificationLog.countDocuments(filter),
      NotificationLog.find(filter)
        .populate('projectId', 'name url')
        .sort({ sentAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ]);

    res.json({
      logs,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
};

exports.sendTestNotification = async (req, res, next) => {
  try {
    const log = await dispatchAlert({
      userId: req.user.id,
      eventType: 'TEST_ALERT',
      subject: '[TestPilot] Test Notification Alert',
      title: 'TestPilot Email Notification Check',
      projectName: 'TestPilot Monitoring Workspace',
      targetUrl: 'https://example.com',
      details: 'This is a verification alert confirming your TestPilot notification preferences and HTML template formatting.',
      actionHint: 'No action required — your alert pipeline is active.',
      bypassCooldown: true
    });

    res.status(201).json({ log });
  } catch (err) {
    next(err);
  }
};
