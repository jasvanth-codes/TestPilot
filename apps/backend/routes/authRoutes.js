const express = require('express');
const router = express.Router();
const auth = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

router.post('/register', auth.register);
router.post('/login', auth.login);
router.post('/demo', auth.demoLogin);
router.post('/forgot-password', auth.forgotPassword);
router.post('/reset-password', auth.resetPassword);
router.get('/verify-email', auth.verifyEmail);
router.post('/verify-email', auth.verifyEmail);
router.get('/me', requireAuth, auth.me);

module.exports = router;
