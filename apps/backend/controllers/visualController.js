const fs = require('fs');
const path = require('path');
const Project = require('../models/Project');
const TestRun = require('../models/TestRun');
const VisualBaseline = require('../models/VisualBaseline');
const VisualComparison = require('../models/VisualComparison');
const {
  getScreenshotsDir,
  getBaselinesDir,
  approveBaselineFromRun
} = require('../services/visualRegressionService');

exports.getProjectVisualHistory = async (req, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, userId: req.user.id }).lean();
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const [baseline, comparisons] = await Promise.all([
      VisualBaseline.findOne({ projectId: project._id }).lean(),
      VisualComparison.find({ projectId: project._id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean()
    ]);

    res.json({ project, baseline, comparisons });
  } catch (err) {
    next(err);
  }
};

exports.updateVisualSettings = async (req, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, userId: req.user.id });
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const threshold = Number(req.body.thresholdPercent ?? 1.0);
    if (Number.isNaN(threshold) || threshold < 0 || threshold > 50) {
      return res.status(400).json({ message: 'Threshold must be between 0% and 50%.' });
    }

    const rawSelectors = Array.isArray(req.body.maskSelectors)
      ? req.body.maskSelectors
      : String(req.body.maskSelectors || '').split(',');
    const cleanSelectors = rawSelectors.map((s) => s.trim()).filter(Boolean).slice(0, 15);

    const baseline = await VisualBaseline.findOneAndUpdate(
      { projectId: project._id },
      {
        userId: req.user.id,
        projectId: project._id,
        thresholdPercent: threshold,
        maskSelectors: cleanSelectors
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ baseline });
  } catch (err) {
    next(err);
  }
};

exports.approveNewBaseline = async (req, res, next) => {
  try {
    const { runId } = req.body;
    const project = await Project.findOne({ _id: req.params.id, userId: req.user.id });
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const run = runId
      ? await TestRun.findOne({ _id: runId, projectId: project._id, userId: req.user.id })
      : await TestRun.findOne({ projectId: project._id, userId: req.user.id }).sort({ createdAt: -1 });

    if (!run) {
      return res.status(404).json({ message: 'No test run screenshot found to approve as baseline.' });
    }

    const baseline = await approveBaselineFromRun({
      userId: req.user.id,
      projectId: project._id,
      run
    });

    res.json({ baseline, message: 'Approved new visual baseline.' });
  } catch (err) {
    next(err);
  }
};

exports.serveVisualImage = async (req, res, next) => {
  try {
    const { projectId, kind, filename } = req.params;
    const project = await Project.findOne({ _id: projectId, userId: req.user.id }).lean();
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const safeName = path.basename(filename);
    const targetPath = kind === 'baseline'
      ? path.join(getBaselinesDir(), safeName)
      : path.join(getScreenshotsDir(), safeName);

    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ message: 'Visual image not found on disk.' });
    }

    res.sendFile(path.resolve(targetPath));
  } catch (err) {
    next(err);
  }
};
