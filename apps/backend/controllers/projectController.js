const Project = require('../models/Project');
const TestRun = require('../models/TestRun');
const Issue = require('../models/Issue');
const { validateTargetUrl } = require('../services/urlValidator');

exports.getDashboard = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const [projects, recentRuns, openIssues] = await Promise.all([
      Project.find({ userId }).sort({ updatedAt: -1 }),
      TestRun.find({ userId }).populate('projectId', 'name url').sort({ createdAt: -1 }).limit(8),
      Issue.find({ userId, status: 'Open' }).populate('projectId', 'name url').sort({ lastDetectedAt: -1 }).limit(10)
    ]);

    const totalWebsites = projects.length;
    const totalTestRuns = await TestRun.countDocuments({ userId });

    let passedChecks = 0;
    let failedChecks = 0;
    for (const p of projects) {
      passedChecks += p.latestSummary?.passed || 0;
      failedChecks += p.latestSummary?.failed || 0;
    }

    res.json({
      stats: { totalWebsites, totalTestRuns, passedChecks, failedChecks },
      projects,
      recentRuns,
      recentIssues: openIssues
    });
  } catch (err) {
    next(err);
  }
};

exports.listProjects = async (req, res, next) => {
  try {
    const projects = await Project.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.json({ projects });
  } catch (err) {
    next(err);
  }
};

exports.createProject = async (req, res, next) => {
  try {
    const { name, url } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Project name is required.' });
    }

    const validatedUrl = await validateTargetUrl(url);
    const project = await Project.create({
      userId: req.user.id,
      name: name.trim(),
      url: validatedUrl
    });

    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
};

exports.updateSchedule = async (req, res, next) => {
  try {
    const { schedule } = req.body;
    if (!['off', 'hourly', 'daily'].includes(schedule)) {
      return res.status(400).json({ message: 'Schedule must be off, hourly, or daily.' });
    }
    const project = await Project.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { schedule },
      { new: true }
    );
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }
    res.json({ project });
  } catch (err) {
    next(err);
  }
};

exports.getProjectDetails = async (req, res, next) => {
  try {
    const project = await Project.findOne({ _id: req.params.id, userId: req.user.id });
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    const [runs, issues] = await Promise.all([
      TestRun.find({ projectId: project._id, userId: req.user.id }).sort({ createdAt: -1 }),
      Issue.find({ projectId: project._id, userId: req.user.id }).sort({ status: 1, lastDetectedAt: -1 })
    ]);

    res.json({ project, runs, issues });
  } catch (err) {
    next(err);
  }
};

exports.deleteProject = async (req, res, next) => {
  try {
    const project = await Project.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    await Promise.all([
      TestRun.deleteMany({ projectId: project._id, userId: req.user.id }),
      Issue.deleteMany({ projectId: project._id, userId: req.user.id })
    ]);

    res.json({ message: 'Project and associated test history deleted.' });
  } catch (err) {
    next(err);
  }
};
