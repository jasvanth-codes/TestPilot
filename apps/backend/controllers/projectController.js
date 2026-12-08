const Project = require('../models/Project');
const TestRun = require('../models/TestRun');
const Issue = require('../models/Issue');
const UptimeCheck = require('../models/UptimeCheck');
const UptimeIncident = require('../models/UptimeIncident');
const ProjectMember = require('../models/ProjectMember');
const IssueComment = require('../models/IssueComment');
const ActivityLog = require('../models/ActivityLog');
const { validateTargetUrl } = require('../services/urlValidator');
const { getAccessibleProjectIds, authorizeProjectAccess } = require('../services/rbacService');

exports.getDashboard = async (req, res, next) => {
  try {
    const projectIds = await getAccessibleProjectIds(req.user.id, req.user.email);
    const [projects, recentRuns, openIssues] = await Promise.all([
      Project.find({ _id: { $in: projectIds } }).sort({ updatedAt: -1 }),
      TestRun.find({ projectId: { $in: projectIds } }).populate('projectId', 'name url').sort({ createdAt: -1 }).limit(8),
      Issue.find({ projectId: { $in: projectIds }, status: 'Open' }).populate('projectId', 'name url').sort({ lastDetectedAt: -1 }).limit(10)
    ]);

    const totalWebsites = projects.length;
    const totalTestRuns = await TestRun.countDocuments({ projectId: { $in: projectIds } });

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
    const projectIds = await getAccessibleProjectIds(req.user.id, req.user.email);
    const projects = await Project.find({ _id: { $in: projectIds } }).sort({ createdAt: -1 });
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
    const { project } = await authorizeProjectAccess(req.user, req.params.id, 'Admin');
    project.schedule = schedule;
    await project.save();
    res.json({ project });
  } catch (err) {
    next(err);
  }
};

exports.getProjectDetails = async (req, res, next) => {
  try {
    const { project, role } = await authorizeProjectAccess(req.user, req.params.id, 'Viewer');

    const [runs, issues] = await Promise.all([
      TestRun.find({ projectId: project._id }).sort({ createdAt: -1 }),
      Issue.find({ projectId: project._id }).sort({ status: 1, lastDetectedAt: -1 })
    ]);

    res.json({ project, role, runs, issues });
  } catch (err) {
    next(err);
  }
};

exports.deleteProject = async (req, res, next) => {
  try {
    const { project } = await authorizeProjectAccess(req.user, req.params.id, 'Owner');
    await Project.deleteOne({ _id: project._id });

    await Promise.all([
      TestRun.deleteMany({ projectId: project._id }),
      Issue.deleteMany({ projectId: project._id }),
      UptimeCheck.deleteMany({ projectId: project._id }),
      UptimeIncident.deleteMany({ projectId: project._id }),
      ProjectMember.deleteMany({ projectId: project._id }),
      IssueComment.deleteMany({ projectId: project._id }),
      ActivityLog.deleteMany({ projectId: project._id })
    ]);

    res.json({ message: 'Project and associated test history deleted.' });
  } catch (err) {
    next(err);
  }
};
