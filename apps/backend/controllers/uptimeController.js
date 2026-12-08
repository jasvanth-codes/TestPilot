const Project = require('../models/Project');
const UptimeCheck = require('../models/UptimeCheck');
const UptimeIncident = require('../models/UptimeIncident');
const { performUptimeCheck, calculateUptimeStats } = require('../services/uptimeService');
const { getAccessibleProjectIds, authorizeProjectAccess } = require('../services/rbacService');
const { assertCanUseUptimeInterval } = require('../services/subscriptionService');

exports.getUptimeOverview = async (req, res, next) => {
  try {
    const projectIds = await getAccessibleProjectIds(req.user.id, req.user.email);
    const projects = await Project.find({ _id: { $in: projectIds } }).sort({ createdAt: -1 }).lean();

    const enriched = await Promise.all(
      projects.map(async (proj) => {
        const [stats, recentChecks] = await Promise.all([
          calculateUptimeStats(proj._id),
          UptimeCheck.find({ projectId: proj._id })
            .sort({ checkedAt: -1 })
            .limit(24)
            .select('status statusCode responseTimeMs errorMessage checkedAt')
            .lean()
        ]);
        return {
          ...proj,
          uptimeStats: stats,
          recentChecks: recentChecks.reverse()
        };
      })
    );

    const openIncidents = await UptimeIncident.find({ projectId: { $in: projectIds }, status: 'Open' })
      .populate('projectId', 'name url')
      .sort({ startedAt: -1 })
      .lean();

    const summary = {
      totalMonitored: projects.filter((p) => p.uptimeIntervalMinutes > 0).length,
      upCount: projects.filter((p) => p.uptimeStatus === 'UP').length,
      degradedCount: projects.filter((p) => p.uptimeStatus === 'DEGRADED').length,
      downCount: projects.filter((p) => p.uptimeStatus === 'DOWN').length
    };

    res.json({ summary, projects: enriched, openIncidents });
  } catch (err) {
    next(err);
  }
};

exports.getProjectUptimeHistory = async (req, res, next) => {
  try {
    const { project } = await authorizeProjectAccess(req.user, req.params.id, 'Viewer');

    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(10, parseInt(req.query.limit || '30', 10)));
    const skip = (page - 1) * limit;

    const [stats, totalChecks, checks, incidents] = await Promise.all([
      calculateUptimeStats(project._id),
      UptimeCheck.countDocuments({ projectId: project._id }),
      UptimeCheck.find({ projectId: project._id })
        .sort({ checkedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      UptimeIncident.find({ projectId: project._id })
        .sort({ startedAt: -1 })
        .limit(25)
        .lean()
    ]);

    res.json({
      project,
      stats,
      checks,
      incidents,
      pagination: { page, limit, total: totalChecks, totalPages: Math.ceil(totalChecks / limit) }
    });
  } catch (err) {
    next(err);
  }
};

exports.updateUptimeInterval = async (req, res, next) => {
  try {
    const interval = Number(req.body.intervalMinutes);
    if (![0, 5, 15, 30, 60].includes(interval)) {
      return res.status(400).json({ message: 'Interval must be 0 (off), 5, 15, 30, or 60 minutes.' });
    }

    const { project } = await authorizeProjectAccess(req.user, req.params.id, 'Admin');
    await assertCanUseUptimeInterval(project.userId, interval);

    project.uptimeIntervalMinutes = interval;
    project.nextUptimeCheckAt = interval > 0 ? new Date() : null;
    await project.save();

    res.json({ project });
  } catch (err) {
    next(err);
  }
};

exports.triggerManualPing = async (req, res, next) => {
  try {
    const { project } = await authorizeProjectAccess(req.user, req.params.id, 'Member');
    const result = await performUptimeCheck(project);
    const stats = await calculateUptimeStats(project._id);
    res.status(201).json({ ...result, stats });
  } catch (err) {
    next(err);
  }
};
