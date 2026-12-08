const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const User = require('../models/User');
const NotificationLog = require('../models/NotificationLog');

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    return null;
  }
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user, pass }
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEmailTemplate({ badgeText, badgeColor, title, projectName, targetUrl, details, actionHint }) {
  return `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f1f5f9; padding:24px;">
    <div style="max-width:580px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0;">
      <div style="background:linear-gradient(135deg, #0284c7, #059669); padding:18px 24px; color:#ffffff;">
        <div style="font-size:18px; font-weight:700; letter-spacing:0.3px;">TestPilot Quality & Uptime Monitor</div>
        <div style="font-size:12px; opacity:0.9; margin-top:2px;">Automated Website Monitoring Platform</div>
      </div>
      <div style="padding:24px;">
        <span style="display:inline-block; background:${badgeColor}; color:#ffffff; font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px; letter-spacing:0.5px;">
          ${escapeHtml(badgeText)}
        </span>
        <h2 style="margin:14px 0 8px; color:#0f172a; font-size:20px;">${escapeHtml(title)}</h2>
        ${projectName ? `<p style="margin:0 0 16px; color:#475569; font-size:14px; line-height:1.5;">
          Website: <strong>${escapeHtml(projectName)}</strong><br/>
          URL: <a href="${escapeHtml(targetUrl)}" style="color:#0284c7;">${escapeHtml(targetUrl)}</a>
        </p>` : ''}
        <div style="background:#f8fafc; border-left:4px solid ${badgeColor}; padding:12px 16px; border-radius:6px; color:#1e293b; font-size:13px; line-height:1.6;">
          ${escapeHtml(details)}
        </div>
        ${actionHint ? `<p style="margin:16px 0 0; color:#334155; font-size:13px;"><strong>Next Step:</strong> ${escapeHtml(actionHint)}</p>` : ''}
      </div>
      <div style="background:#f8fafc; padding:14px 24px; border-top:1px solid #e2e8f0; font-size:11px; color:#64748b;">
        Sent by TestPilot Monitoring Platform
      </div>
    </div>
  </div>`;
}

async function sendAuthEmail({ to, subject, badgeText, title, details, actionUrl, buttonLabel }) {
  const htmlBody = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f1f5f9; padding:24px;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0;">
      <div style="background:linear-gradient(135deg, #0284c7, #059669); padding:18px 24px; color:#ffffff;">
        <div style="font-size:18px; font-weight:700;">TestPilot</div>
        <div style="font-size:12px; opacity:0.9;">Account Security & Verification</div>
      </div>
      <div style="padding:24px;">
        <span style="display:inline-block; background:#0284c7; color:#ffffff; font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px;">
          ${escapeHtml(badgeText)}
        </span>
        <h2 style="margin:14px 0 8px; color:#0f172a; font-size:20px;">${escapeHtml(title)}</h2>
        <p style="margin:0 0 18px; color:#475569; font-size:14px; line-height:1.6;">${escapeHtml(details)}</p>
        <a href="${escapeHtml(actionUrl)}" style="display:inline-block; background:#0284c7; color:#ffffff; text-decoration:none; font-weight:600; font-size:14px; padding:11px 20px; border-radius:8px;">
          ${escapeHtml(buttonLabel)}
        </a>
        <p style="margin:18px 0 0; color:#64748b; font-size:12px; word-break:break-all;">
          Or copy this link: ${escapeHtml(actionUrl)}
        </p>
      </div>
    </div>
  </div>`;

  const transporter = getTransporter();
  if (!transporter) {
    console.log(`[TestPilot Auth Email Preview] To: ${to} | Subject: ${subject} | Link: ${actionUrl}`);
    return { mode: 'PREVIEW_LOGGED', actionUrl };
  }

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text: `${title}\n\n${details}\n\nOpen link: ${actionUrl}`,
    html: htmlBody
  });

  return { mode: 'SENT' };
}

const EVENT_META = {
  WEBSITE_DOWN: { prefKey: 'onWebsiteDown', badgeText: 'DOWNTIME ALERT', badgeColor: '#dc2626' },
  WEBSITE_RECOVERY: { prefKey: 'onWebsiteRecovery', badgeText: 'RECOVERED', badgeColor: '#16a34a' },
  NEW_CRITICAL_ISSUE: { prefKey: 'onCriticalIssue', badgeText: 'CRITICAL ISSUE', badgeColor: '#dc2626' },
  REPEATED_ISSUE: { prefKey: 'onRepeatedIssue', badgeText: 'REPEATED DEFECT', badgeColor: '#d97706' },
  SCHEDULED_FAILURE: { prefKey: 'onScheduledFailure', badgeText: 'SCHEDULED SCAN ERROR', badgeColor: '#7c3aed' },
  TEST_ALERT: { prefKey: null, badgeText: 'TEST NOTIFICATION', badgeColor: '#0284c7' }
};

async function dispatchAlert({
  userId,
  projectId = null,
  eventType,
  subject,
  title,
  projectName,
  targetUrl,
  details,
  actionHint = '',
  dedupeKey,
  bypassCooldown = false
}) {
  const uid = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : userId;
  const user = await User.findById(uid).lean();
  if (!user) return null;

  const prefs = user.notificationPreferences || {};
  if (eventType !== 'TEST_ALERT' && prefs.enabled === false) return null;

  const meta = EVENT_META[eventType] || EVENT_META.TEST_ALERT;
  if (meta.prefKey && prefs[meta.prefKey] === false) return null;

  const recipient = (prefs.alertEmail || user.email || '').trim();
  if (!recipient) return null;

  const htmlBody = buildEmailTemplate({
    badgeText: meta.badgeText,
    badgeColor: meta.badgeColor,
    title,
    projectName,
    targetUrl,
    details,
    actionHint
  });

  const cooldownMin = Number(prefs.cooldownMinutes || 60);
  if (!bypassCooldown && dedupeKey) {
    const cutoff = new Date(Date.now() - cooldownMin * 60 * 1000);
    const recentSame = await NotificationLog.findOne({
      userId: uid,
      dedupeKey,
      deliveryStatus: { $in: ['SENT', 'PREVIEW_LOGGED'] },
      sentAt: { $gte: cutoff }
    }).lean();

    if (recentSame) {
      return NotificationLog.create({
        userId: uid,
        projectId,
        eventType,
        recipient,
        subject,
        summaryText: details.slice(0, 240),
        htmlBody,
        dedupeKey,
        deliveryStatus: 'SUPPRESSED_COOLDOWN'
      });
    }
  }

  const transporter = getTransporter();
  if (!transporter) {
    return NotificationLog.create({
      userId: uid,
      projectId,
      eventType,
      recipient,
      subject,
      summaryText: details.slice(0, 240),
      htmlBody,
      dedupeKey: dedupeKey || `${eventType}:${Date.now()}`,
      deliveryStatus: 'PREVIEW_LOGGED'
    });
  }

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: recipient,
      subject,
      text: `${title}\nWebsite: ${projectName} (${targetUrl})\n${details}`,
      html: htmlBody
    });

    return NotificationLog.create({
      userId: uid,
      projectId,
      eventType,
      recipient,
      subject,
      summaryText: details.slice(0, 240),
      htmlBody,
      dedupeKey: dedupeKey || `${eventType}:${Date.now()}`,
      deliveryStatus: 'SENT'
    });
  } catch (err) {
    return NotificationLog.create({
      userId: uid,
      projectId,
      eventType,
      recipient,
      subject,
      summaryText: details.slice(0, 240),
      htmlBody,
      dedupeKey: dedupeKey || `${eventType}:${Date.now()}`,
      deliveryStatus: 'FAILED',
      errorMessage: String(err.message || 'SMTP send failed').slice(0, 250)
    });
  }
}

module.exports = { dispatchAlert, buildEmailTemplate, sendAuthEmail };
