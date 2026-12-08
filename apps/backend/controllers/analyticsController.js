const { buildAnalyticsOverview, analyticsToCsv } = require('../services/analyticsService');

exports.getAnalyticsOverview = async (req, res, next) => {
  try {
    const { range = '30d', projectId = null } = req.query;
    const report = await buildAnalyticsOverview({
      userId: req.user.id,
      projectId,
      range
    });
    res.json(report);
  } catch (err) {
    next(err);
  }
};

exports.exportAnalyticsReport = async (req, res, next) => {
  try {
    const { format = 'csv', range = '30d', projectId = null } = req.query;
    const report = await buildAnalyticsOverview({
      userId: req.user.id,
      projectId,
      range
    });

    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="TestPilot-Analytics-${report.range}-${stamp}.json"`);
      return res.send(JSON.stringify(report, null, 2));
    }

    const csv = analyticsToCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="TestPilot-Analytics-${report.range}-${stamp}.csv"`);
    return res.send(csv);
  } catch (err) {
    next(err);
  }
};
