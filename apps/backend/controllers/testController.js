const path = require('path');
const fs = require('fs');
const Project = require('../models/Project');
const TestRun = require('../models/TestRun');
const Issue = require('../models/Issue');
const { executeProjectScan } = require('../services/scanOrchestrator');

exports.runTestForProject = async (req, res, next) => {
  const project = await Project.findOne({ _id: req.params.id, userId: req.user.id });
  if (!project) {
    return res.status(404).json({ message: 'Project not found.' });
  }

  try {
    const result = await executeProjectScan(project);
    res.status(201).json(result);
  } catch (err) {
    project.latestStatus = 'ERROR';
    await project.save().catch(() => {});
    next(err);
  }
};

exports.getTestRun = async (req, res, next) => {
  try {
    const run = await TestRun.findOne({ _id: req.params.runId, userId: req.user.id })
      .populate('projectId', 'name url');
    if (!run) {
      return res.status(404).json({ message: 'Test run not found.' });
    }
    res.json({ run });
  } catch (err) {
    next(err);
  }
};

exports.listIssues = async (req, res, next) => {
  try {
    const filter = { userId: req.user.id };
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
    const run = await TestRun.findOne({ _id: runId, userId: req.user.id });
    if (!run) {
      return res.status(404).json({ message: 'Report or artifact not found.' });
    }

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
