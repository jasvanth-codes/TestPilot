const path = require('path');
const fs = require('fs');
const TestRun = require('../models/TestRun');
const Issue = require('../models/Issue');
const { executeProjectScan } = require('../services/scanOrchestrator');
const { getAccessibleProjectIds, authorizeProjectAccess } = require('../services/rbacService');

exports.runTestForProject = async (req, res, next) => {
  let project;
  try {
    const access = await authorizeProjectAccess(req.user, req.params.id, 'Member');
    project = access.project;
    const result = await executeProjectScan(project);
    res.status(201).json(result);
  } catch (err) {
    if (project && err.statusCode !== 403) {
      project.latestStatus = 'ERROR';
      await project.save().catch(() => {});
    }
    next(err);
  }
};

exports.getTestRun = async (req, res, next) => {
  try {
    const run = await TestRun.findById(req.params.runId).populate('projectId', 'name url');
    if (!run) {
      return res.status(404).json({ message: 'Test run not found.' });
    }
    await authorizeProjectAccess(req.user, run.projectId._id || run.projectId, 'Viewer');
    res.json({ run });
  } catch (err) {
    next(err);
  }
};

exports.listIssues = async (req, res, next) => {
  try {
    const projectIds = await getAccessibleProjectIds(req.user.id, req.user.email);
    const filter = { projectId: { $in: projectIds } };
    if (req.query.status && ['Open', 'Resolved'].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (req.query.severity) {
      filter.severity = req.query.severity;
    }
    const issues = await Issue.find(filter)
      .populate('projectId', 'name url')
      .sort({ status: 1, lastDetectedAt: -1 });
    res.json({ issues });
  } catch (err) {
    next(err);
  }
};

exports.downloadArtifact = async (req, res, next) => {
  try {
    const { runId, type } = req.params;
    const run = await TestRun.findById(runId);
    if (!run) {
      return res.status(404).json({ message: 'Report or artifact not found.' });
    }
    await authorizeProjectAccess(req.user, run.projectId, 'Viewer');

    const engineDir = process.env.ENGINE_DIR || path.resolve(__dirname, '../../engine');
    let targetFile = null;

    if (type === 'pdf' && run.pdfReportFile) {
      targetFile = path.join(engineDir, 'reports', path.basename(run.pdfReportFile));
    } else if (type === 'json' && run.jsonReportFile) {
      targetFile = path.join(engineDir, 'reports', path.basename(run.jsonReportFile));
    } else if (type === 'desktop' && run.desktopScreenshot) {
      targetFile = path.join(engineDir, 'screenshots', path.basename(run.desktopScreenshot));
    } else if (type === 'mobile' && run.mobileScreenshot) {
      targetFile = path.join(engineDir, 'screenshots', path.basename(run.mobileScreenshot));
    }

    if (!targetFile || !fs.existsSync(targetFile)) {
      return res.status(404).json({ message: 'Requested artifact file is unavailable on disk.' });
    }

    if (type === 'pdf') {
      res.setHeader('Content-Disposition', `attachment; filename="TestPilot-Report-${run._id}.pdf"`);
    }
    res.sendFile(path.resolve(targetFile));
  } catch (err) {
    next(err);
  }
};
