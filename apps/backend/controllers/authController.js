const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendAuthEmail } = require('../services/emailService');

function signToken(user) {
  return jwt.sign(
    { id: user._id, email: user.email, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function generateSecureToken() {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  return { rawToken, tokenHash };
}

function getClientBaseUrl() {
  return (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');
}

exports.register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ message: 'Name, valid email, and password (min 6 chars) are required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { rawToken, tokenHash } = generateSecureToken();

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      isEmailVerified: false,
      emailVerifyTokenHash: tokenHash,
      emailVerifyExpires: new Date(Date.now() + 24 * 60 * 60 * 1000)
    });

    const verifyUrl = `${getClientBaseUrl()}/verify-email?token=${rawToken}`;
    const mailResult = await sendAuthEmail({
      to: user.email,
      subject: 'Verify your TestPilot account email',
      badgeText: 'EMAIL VERIFICATION',
      title: `Welcome to TestPilot, ${user.name}!`,
      details: 'Confirm your email address so you can receive uptime alerts, scan reports, and password recovery links.',
      actionUrl: verifyUrl,
      buttonLabel: 'Verify Email Address'
    });

    res.status(201).json({
      token: signToken(user),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isEmailVerified: user.isEmailVerified
      },
      verificationEmailSent: mailResult.mode === 'SENT',
      ...(mailResult.mode === 'PREVIEW_LOGGED' ? { previewVerifyUrl: verifyUrl } : {})
    });
  } catch (err) {
    next(err);
  }
};

exports.verifyEmail = async (req, res, next) => {
  try {
    const token = String(req.query.token || req.body?.token || '').trim();
    if (!token) {
      return res.status(400).json({ message: 'Verification token is required.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      emailVerifyTokenHash: tokenHash,
      emailVerifyExpires: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({ message: 'Verification link is invalid or has expired.' });
    }

    user.isEmailVerified = true;
    user.emailVerifyTokenHash = null;
    user.emailVerifyExpires = null;
    await user.save();

    res.json({ message: 'Email address verified successfully!' });
  } catch (err) {
    next(err);
  }
};

exports.forgotPassword = async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').toLowerCase().trim();
    if (!email) {
      return res.status(400).json({ message: 'Please enter your email address.' });
    }

    const user = await User.findOne({ email });
    // Always return generic success message to prevent email enumeration
    const genericMsg = 'If an account exists for that email, a password reset link has been sent.';
    if (!user || user.isDemo) {
      return res.json({ message: genericMsg });
    }

    const { rawToken, tokenHash } = generateSecureToken();
    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
    await user.save();

    const resetUrl = `${getClientBaseUrl()}/reset-password?token=${rawToken}`;
    const mailResult = await sendAuthEmail({
      to: user.email,
      subject: 'Reset your TestPilot password',
      badgeText: 'PASSWORD RESET',
      title: 'Reset Your Password',
      details: 'We received a request to reset your TestPilot password. This link expires in 30 minutes. If you did not request this, you can safely ignore this email.',
      actionUrl: resetUrl,
      buttonLabel: 'Reset Password'
    });

    res.json({
      message: genericMsg,
      ...(mailResult.mode === 'PREVIEW_LOGGED' ? { previewResetUrl: process.env.NODE_ENV === 'production' ? undefined : resetUrl, } : {})
    });
  } catch (err) {
    next(err);
  }
};

exports.resetPassword = async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    const password = String(req.body?.password || '');

    if (!token || password.length < 6) {
      return res.status(400).json({ message: 'Valid reset token and new password (min 6 chars) are required.' });
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpires: { $gt: new Date() }
    });

    if (!user) {
      return res.status(400).json({ message: 'Password reset link is invalid or has expired.' });
    }

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpires = null;
    user.isEmailVerified = true;
    await user.save();

    res.json({ message: 'Password updated successfully. You can now sign in.' });
  } catch (err) {
    next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    res.json({
      token: signToken(user),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isEmailVerified: Boolean(user.isEmailVerified)
      }
    });
  } catch (err) {
    next(err);
  }
};

exports.demoLogin = async (_req, res, next) => {
  try {
    const demoEmail = 'demo@testpilot.local';
    let user = await User.findOne({ email: demoEmail });
    if (!user) {
      const passwordHash = await bcrypt.hash('DemoPass123!', 10);
      user = await User.create({
        name: 'Demo Agency Account',
        email: demoEmail,
        passwordHash,
        isDemo: true,
        isEmailVerified: true
      });
    }

    res.json({
      token: signToken(user),
      user: { id: user._id, name: user.name, email: user.email, isDemo: true, isEmailVerified: true }
    });
  } catch (err) {
    next(err);
  }
};

exports.me = async (req, res) => {
  res.json({ user: req.user });
};

