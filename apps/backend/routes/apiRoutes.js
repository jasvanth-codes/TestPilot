const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const projects = require('../controllers/projectController');
const tests = require('../controllers/testController');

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

module.exports = router;
