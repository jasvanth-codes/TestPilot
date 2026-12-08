const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const projects = require('../controllers/projectController');
const tests = require('../controllers/testController');
const uptime = require('../controllers/uptimeController');
const notifications = require('../controllers/notificationController');
const analytics = require('../controllers/analyticsController');
const ai = require('../controllers/aiController');
const visual = require('../controllers/visualController');
const team = require('../controllers/teamController');
const subscription = require('../controllers/subscriptionController');

router.use(requireAuth);

router.get('/dashboard', projects.getDashboard);
router.get('/projects', projects.listProjects);
router.post('/projects', projects.createProject);
router.get('/projects/:id', projects.getProjectDetails);
router.patch('/projects/:id/schedule', projects.updateSchedule);
router.delete('/projects/:id', projects.deleteProject);

router.post('/projects/:id/run', tests.runTestForProject);
router.get('/runs/:runId', tests.getTestRun);
router.get('/runs/:runId/artifacts/:type', tests.downloadArtifact);
router.get('/issues', tests.listIssues);

// Phase 1: Uptime Monitoring
router.get('/uptime/overview', uptime.getUptimeOverview);
router.get('/uptime/projects/:id', uptime.getProjectUptimeHistory);
router.patch('/uptime/projects/:id/interval', uptime.updateUptimeInterval);
router.post('/uptime/projects/:id/ping', uptime.triggerManualPing);

// Phase 2: Smart Email Notifications
router.get('/notifications/settings', notifications.getNotificationSettings);
router.put('/notifications/settings', notifications.updateNotificationSettings);
router.get('/notifications/history', notifications.getNotificationHistory);
router.post('/notifications/test', notifications.sendTestNotification);

// Phase 3: Website Health Analytics
router.get('/analytics/overview', analytics.getAnalyticsOverview);
router.get('/analytics/export', analytics.exportAnalyticsReport);

// Phase 4: AI Bug Analyzer
router.post('/ai/analyze', ai.analyzeBug);
router.get('/ai/history', ai.getAnalysisHistory);

// Phase 5: Visual Regression Testing
router.get('/visual/projects/:id', visual.getProjectVisualHistory);
router.put('/visual/projects/:id/settings', visual.updateVisualSettings);
router.post('/visual/projects/:id/approve-baseline', visual.approveNewBaseline);
router.get('/visual/projects/:projectId/image/:kind/:filename', visual.serveVisualImage);

// Phase 6: Team Collaboration & RBAC
router.get('/team/invites/pending', team.getPendingInvites);
router.post('/team/invites/:inviteId/accept', team.acceptInvite);
router.get('/team/projects/:projectId', team.getProjectTeam);
router.post('/team/projects/:projectId/members', team.inviteMember);
router.patch('/team/projects/:projectId/members/:memberId', team.updateMemberRole);
router.delete('/team/projects/:projectId/members/:memberId', team.removeMember);
router.patch('/team/issues/:issueId/assign', team.assignIssue);
router.get('/team/issues/:issueId/comments', team.getIssueComments);
router.post('/team/issues/:issueId/comments', team.addIssueComment);

// Phase 7: SaaS Subscription & Usage
router.get('/subscription', subscription.getSubscriptionOverview);
router.post('/subscription/plan', subscription.changeSubscriptionPlan);
router.post('/subscription/razorpay/order', subscription.createRazorpayOrder);
router.post('/subscription/razorpay/verify', subscription.verifyRazorpayPayment);

module.exports = router;

