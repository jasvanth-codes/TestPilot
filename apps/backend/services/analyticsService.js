const mongoose = require('mongoose');
const Project = require('../models/Project');
const TestRun = require('../models/TestRun');
const UptimeCheck = require('../models/UptimeCheck');
const Issue = require('../models/Issue');

function parseRangeDays(rangeParam) {
  if (rangeParam === '7d') return 7;
  if (rangeParam === '90d') return 90;
  return 30;
}

function formatDayKey(dateObj) {
  return new Date(dateObj).toISOString().slice(0, 10);
}

function computeTransparentHealthScore({ checkPassRate, uptimePercent, avgLatencyMs, issueResolutionRate }) {
  // Transparent weighted rubric (100 points total):
  // 1. Automated Inspection Check Pass Rate: 40%
  // 2. Uptime Availability Rate: 35%
  // 3. Response Latency Score (<=500ms = 100, >=3000ms = 20): 15%
  // 4. Issue Resolution Rate: 10%
  const safePass = checkPassRate !== null ? checkPassRate : 100;
  const safeUptime = uptimePercent !== null ? uptimePercent : 100;

  let latencyScore = 100;
  if (avgLatencyMs !== null && avgLatencyMs > 500) {
    const penalty = Math.min(80, Math.round(((avgLatencyMs - 500) / 2500) * 80));
    latencyScore = Math.max(20, 100 - penalty);
  }

  const safeResolution = issueResolutionRate !== null ? issueResolutionRate : 100;

  const weightedTotal = Math.round(
    safePass * 0.40 +
    safeUptime * 0.35 +
    latencyScore * 0.15 +
    safeResolution * 0.10
  );

  return {
    overallScore: Math.min(100, Math.max(0, weightedTotal)),
    formulaDescription: '40% Check Pass Rate + 35% Uptime Availability + 15% Latency Speed + 10% Issue Resolution',
    components: [
      {
        label: 'Automated Check Pass Rate',
        weightPercent: 40,
        rawMetric: checkPassRate !== null ? `${checkPassRate}%` : 'No runs yet (default 100%)',
        score: Math.round(safePass)
      },
      {
        label: 'Uptime Availability',
        weightPercent: 35,
        rawMetric: uptimePercent !== null ? `${uptimePercent}%` : 'No pings yet (default 100%)',
        score: Math.round(safeUptime)
      },
      {
        label: 'Response Latency Speed',
        weightPercent: 15,
        rawMetric: avgLatencyMs !== null ? `${avgLatencyMs} ms avg` : 'No latency data (default 100%)',
        score: latencyScore
      },
      {
        label: 'Issue Resolution Rate',
        weightPercent: 10,
        rawMetric: issueResolutionRate !== null ? `${issueResolutionRate}% resolved` : '0 issues logged (default 100%)',
        score: Math.round(safeResolution)
      }
    ]
  };
}

async function buildAnalyticsOverview({ userId, projectId = null, range = '30d' }) {
  const days = parseRangeDays(range);
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const projectFilter = { userId };
  if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
    projectFilter._id = new mongoose.Types.ObjectId(projectId);
  }

  const projects = await Project.find(projectFilter).sort({ name: 1 }).lean();
  const projectIds = projects.map((p) => p._id);

  const runFilter = { userId, projectId: { $in: projectIds }, createdAt: {$gte: since } };
  const uptimeFilter = { userId, projectId: { $in: projectIds }, checkedAt: {$gte: since } };
  const issueFilter = { userId, projectId: { $in: projectIds } };

  const [runs, uptimeChecks, issues] = await Promise.all([
    TestRun.find(runFilter).sort({ createdAt: 1 }).lean(),
    UptimeCheck.find(uptimeFilter).sort({ checkedAt: 1 }).lean(),
    Issue.find(issueFilter).lean()
  ]);

  // Daily trend buckets
  const dailyMap = new Map();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = formatDayKey(d);
    dailyMap.set(key, {
      date: key,
      runsTotal: 0,
      runsPassed: 0,
      runsFailed: 0,
      checksPassed: 0,
      checksTotal: 0,
      uptimeTotal: 0,
      uptimeHealthy: 0,
      latencySum: 0,
      latencyCount: 0,
      issuesDetected: 0
    });
  }

  let totalChecksPassed = 0;
  let totalChecksExecuted = 0;
  const failingCheckCounter = new Map();

  for (const run of runs) {
    const dayKey = formatDayKey(run.createdAt);
    const bucket = dailyMap.get(dayKey);
    const pCount = run.summary?.passed || 0;
    const tCount = run.summary?.total || 0;
    totalChecksPassed += pCount;
    totalChecksExecuted += tCount;

    if (bucket) {
      bucket.runsTotal += 1;
      if (run.overallStatus === 'PASS') bucket.runsPassed += 1;
      if (run.overallStatus === 'FAIL') bucket.runsFailed += 1;
      bucket.checksPassed += pCount;
      bucket.checksTotal += tCount;
    }

    for (const chk of run.checks || []) {
      if (chk.status === 'FAIL' || chk.status === 'WARNING') {
        const prev = failingCheckCounter.get(chk.key) || {
          key: chk.key,
          name: chk.name,
          severity: chk.severity,
          failCount: 0
        };
        prev.failCount += 1;
        failingCheckCounter.set(chk.key, prev);
      }
    }
  }

  let healthyPings = 0;
  let latencySumAll = 0;
  for (const chk of uptimeChecks) {
    const dayKey = formatDayKey(chk.checkedAt);
    const bucket = dailyMap.get(dayKey);
    const isHealthy = chk.status === 'UP' || chk.status === 'DEGRADED';
    if (isHealthy) healthyPings += 1;
    latencySumAll += chk.responseTimeMs || 0;

    if (bucket) {
      bucket.uptimeTotal += 1;
      if (isHealthy) bucket.uptimeHealthy += 1;
      bucket.latencySum += chk.responseTimeMs || 0;
      bucket.latencyCount += 1;
    }
  }

  let openIssues = 0;
  let resolvedIssues = 0;
  for (const iss of issues) {
    if (iss.status === 'Resolved') resolvedIssues += 1;
    else openIssues += 1;

    if (iss.createdAt && new Date(iss.createdAt) >= since) {
      const dayKey = formatDayKey(iss.createdAt);
      const bucket = dailyMap.get(dayKey);
      if (bucket) bucket.issuesDetected += 1;
    }
  }

  const dailyTrends = Array.from(dailyMap.values()).map((b) => ({
    date: b.date,
    runsTotal: b.runsTotal,
    runsPassed: b.runsPassed,
    runsFailed: b.runsFailed,
    passRate: b.checksTotal > 0 ? Math.round((b.checksPassed / b.checksTotal) * 100) : null,
    uptimePercent: b.uptimeTotal > 0 ? Number(((b.uptimeHealthy / b.uptimeTotal) * 100).toFixed(1)) : null,
    avgLatencyMs: b.latencyCount > 0 ? Math.round(b.latencySum / b.latencyCount) : null,
    issuesDetected: b.issuesDetected
  }));

  const checkPassRate = totalChecksExecuted > 0
    ? Number(((totalChecksPassed / totalChecksExecuted) * 100).toFixed(1))
    : null;
  const uptimePercent = uptimeChecks.length > 0
    ? Number(((healthyPings / uptimeChecks.length) * 100).toFixed(2))
    : null;
  const avgLatencyMs = uptimeChecks.length > 0
    ? Math.round(latencySumAll / uptimeChecks.length)
    : null;
  const totalIssues = openIssues + resolvedIssues;
  const issueResolutionRate = totalIssues > 0
    ? Number(((resolvedIssues / totalIssues) * 100).toFixed(1))
    : null;

  const healthScore = computeTransparentHealthScore({
    checkPassRate,
    uptimePercent,
    avgLatencyMs,
    issueResolutionRate
  });

  const topFailingChecks = Array.from(failingCheckCounter.values())
    .sort((a, b) => b.failCount - a.failCount)
    .slice(0, 8);

  // Project-wise breakdown
  const projectBreakdown = projects.map((proj) => {
    const pRuns = runs.filter((r) => String(r.projectId) === String(proj._id));
    const pPings = uptimeChecks.filter((u) => String(u.projectId) === String(proj._id));
    const pIssues = issues.filter((i) => String(i.projectId) === String(proj._id));

    const pHealthy = pPings.filter((u) => u.status === 'UP' || u.status === 'DEGRADED').length;
    const pUptime = pPings.length > 0 ? Number(((pHealthy / pPings.length) * 100).toFixed(1)) : null;
    const pAvgLat = pPings.length > 0
      ? Math.round(pPings.reduce((s, u) => s + (u.responseTimeMs || 0), 0) / pPings.length)
      : null;

    const latestTotal = proj.latestSummary?.total || 0;
    const latestPassRate = latestTotal > 0
      ? Math.round(((proj.latestSummary?.passed || 0) / latestTotal) * 100)
      : null;

    const pOpen = pIssues.filter((i) => i.status === 'Open').length;
    const pResolved = pIssues.filter((i) => i.status === 'Resolved').length;
    const pResRate = pOpen + pResolved > 0 ? Math.round((pResolved / (pOpen + pResolved)) * 100) : null;

    const scoreObj = computeTransparentHealthScore({
      checkPassRate: latestPassRate,
      uptimePercent: pUptime,
      avgLatencyMs: pAvgLat,
      issueResolutionRate: pResRate
    });

    return {
      projectId: proj._id,
      name: proj.name,
      url: proj.url,
      latestStatus: proj.latestStatus,
      uptimeStatus: proj.uptimeStatus,
      totalRuns: pRuns.length,
      uptimePercent: pUptime,
      avgLatencyMs: pAvgLat,
      openIssues: pOpen,
      resolvedIssues: pResolved,
      healthScore: scoreObj.overallScore
    };
  });

  return {
    range: `${days}d`,
    days,
    generatedAt: new Date().toISOString(),
    kpis: {
      totalProjects: projects.length,
      totalRuns: runs.length,
      checkPassRate,
      uptimePercent,
      avgLatencyMs,
      openIssues,
      resolvedIssues,
      issueResolutionRate
    },
    healthScore,
    dailyTrends,
    topFailingChecks,
    projectBreakdown
  };
}

function analyticsToCsv(report) {
  const lines = [];
  lines.push('Section,MetricOrDate,Value1,Value2,Value3,Value4');
  lines.push(`Summary,HealthScore,${report.healthScore.overallScore},Range:${report.range},,`);
  lines.push(`Summary,TotalRuns,${report.kpis.totalRuns},CheckPassRate:${report.kpis.checkPassRate ?? 'N/A'}%,Uptime:${report.kpis.uptimePercent ?? 'N/A'}%,AvgLatencyMs:${report.kpis.avgLatencyMs ?? 'N/A'}`);
  lines.push(`Issues,OpenIssues,${report.kpis.openIssues},ResolvedIssues:${report.kpis.resolvedIssues},ResolutionRate:${report.kpis.issueResolutionRate ?? 'N/A'}%,`);
  lines.push('');
  lines.push('DailyTrend,Date,RunsTotal,PassRatePercent,UptimePercent,AvgLatencyMs');
  for (const d of report.dailyTrends) {
    lines.push(`DailyTrend,${d.date},${d.runsTotal},${d.passRate ?? ''},${d.uptimePercent ?? ''},${d.avgLatencyMs ?? ''}`);
  }
  lines.push('');
  lines.push('ProjectBreakdown,Name,URL,HealthScore,UptimePercent,OpenIssues');
  for (const p of report.projectBreakdown) {
    const safeName = `"${String(p.name || '').replace(/"/g, '""')}"`;
    const safeUrl = `"${String(p.url || '').replace(/"/g, '""')}"`;
    lines.push(`ProjectBreakdown,${safeName},${safeUrl},${p.healthScore},${p.uptimePercent ?? ''},${p.openIssues}`);
  }
  return lines.join('\r\n');
}

module.exports = { buildAnalyticsOverview, analyticsToCsv };
