const Project = require('../models/Project');
const UptimeCheck = require('../models/UptimeCheck');
const UptimeIncident = require('../models/UptimeIncident');
const { validateTargetUrl } = require('./urlValidator');
const { dispatchAlert } = require('./emailService');

const DEGRADED_THRESHOLD_MS = 2500;
const REQUEST_TIMEOUT_MS = 10000;

async function probeUrl(safeUrl) {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    let res = await fetch(safeUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'TestPilot-UptimeMonitor/3.0' }
    });

    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await fetch(safeUrl, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: { 'User-Agent': 'TestPilot-UptimeMonitor/3.0' }
      });
    }

    if (res.url && res.url !== safeUrl) {
      await validateTargetUrl(res.url);
    }

    const responseTimeMs = Date.now() - start;
    if (res.status >= 500 || res.status === 404) {
      return {
        status: 'DOWN',
        statusCode: res.status,
        responseTimeMs,
        errorMessage: `HTTP ${res.status} ${res.statusText || 'Error'}`.trim()
      };
    }

    if (responseTimeMs >= DEGRADED_THRESHOLD_MS) {
      return {
        status: 'DEGRADED',
        statusCode: res.status,
        responseTimeMs,
        errorMessage: `Slow response (${responseTimeMs} ms >= ${DEGRADED_THRESHOLD_MS} ms)`
      };
    }

    return {
      status: 'UP',
      statusCode: res.status,
      responseTimeMs,
      errorMessage: ''
    };
  } catch (err) {
    const responseTimeMs = Date.now() - start;
    const msg = err.name === 'AbortError'
      ? `Request timed out after ${REQUEST_TIMEOUT_MS} ms`
      : (err.cause?.code || err.message || 'Network failure');
    return {
      status: 'DOWN',
      statusCode: null,
      responseTimeMs,
      errorMessage: String(msg).slice(0, 200)
    };
  } finally {
    clearTimeout(timer);
  }
}

async function performUptimeCheck(project) {
  const safeUrl = await validateTargetUrl(project.url);
  const probe = await probeUrl(safeUrl);
  const now = new Date();

  const checkDoc = await UptimeCheck.create({
    userId: project.userId,
    projectId: project._id,
    status: probe.status,
    statusCode: probe.statusCode,
    responseTimeMs: probe.responseTimeMs,
    errorMessage: probe.errorMessage,
    checkedAt: now
  });

  const openIncident = await UptimeIncident.findOne({
    projectId: project._id,
    status: 'Open'
  }).sort({ startedAt: -1 });

  if (probe.status === 'DOWN' || probe.status === 'DEGRADED') {
    if (!openIncident) {
      await UptimeIncident.create({
        userId: project.userId,
        projectId: project._id,
        status: 'Open',
        incidentType: probe.status,
        reason: probe.errorMessage || `Website status reported ${probe.status}`,
        startedAt: now
      });

      if (probe.status === 'DOWN') {
        await dispatchAlert({
          userId: project.userId,
          projectId: project._id,
          eventType: 'WEBSITE_DOWN',
          subject: `[TestPilot Alert] Website DOWN: ${project.name}`,
          title: `${project.name} is unreachable`,
          projectName: project.name,
          targetUrl: safeUrl,
          details: probe.errorMessage || 'HTTP availability check failed.',
          actionHint: 'Check server status, DNS routing, SSL certificates, and application logs.',
          dedupeKey: `WEBSITE_DOWN:${project._id}`
        }).catch(() => {});
      }
    } else if (openIncident.incidentType === 'DEGRADED' && probe.status === 'DOWN') {
      openIncident.incidentType = 'DOWN';
      openIncident.reason = probe.errorMessage || 'Escalated from DEGRADED to DOWN';
      await openIncident.save();

      await dispatchAlert({
        userId: project.userId,
        projectId: project._id,
        eventType: 'WEBSITE_DOWN',
        subject: `[TestPilot Alert] Website DOWN: ${project.name}`,
        title: `${project.name} escalated from DEGRADED to DOWN`,
        projectName: project.name,
        targetUrl: safeUrl,
        details: probe.errorMessage || 'HTTP availability check failed.',
        actionHint: 'Inspect server health and hosting status immediately.',
        dedupeKey: `WEBSITE_DOWN:${project._id}`
      }).catch(() => {});
    }
  } else if (probe.status === 'UP' && openIncident) {
    const wasDown = openIncident.incidentType === 'DOWN';
    openIncident.status = 'Resolved';
    openIncident.resolvedAt = now;
    openIncident.durationSeconds = Math.max(1, Math.round((now - openIncident.startedAt) / 1000));
    await openIncident.save();

    if (wasDown) {
      await dispatchAlert({
        userId: project.userId,
        projectId: project._id,
        eventType: 'WEBSITE_RECOVERY',
        subject: `[TestPilot Recovered] ${project.name} is back UP`,
        title: `${project.name} has recovered`,
        projectName: project.name,
        targetUrl: safeUrl,
        details: `Website responded with HTTP ${probe.statusCode || 200} in ${probe.responseTimeMs} ms after ${openIncident.durationSeconds}s downtime.`,
        actionHint: 'Verify recent deployments and review incident timeline in Uptime Monitoring.',
        dedupeKey: `WEBSITE_RECOVERY:${project._id}:${openIncident._id}`
      }).catch(() => {});
    }
  }

  project.uptimeStatus = probe.status;
  project.lastUptimeCheckedAt = now;
  project.lastResponseTimeMs = probe.responseTimeMs;
  if (project.uptimeIntervalMinutes > 0) {
    project.nextUptimeCheckAt = new Date(now.getTime() + project.uptimeIntervalMinutes * 60 * 1000);
  } else {
    project.nextUptimeCheckAt = null;
  }
  await project.save();

  return { check: checkDoc, project };
}

async function calculateUptimeStats(projectId) {
  const now = Date.now();
  const windows = [
    { key: 'daily', ms: 24 * 60 * 60 * 1000 },
    { key: 'weekly', ms: 7 * 24 * 60 * 60 * 1000 },
    { key: 'monthly', ms: 30 * 24 * 60 * 60 * 1000 }
  ];

  const stats = {};
  for (const w of windows) {
    const since = new Date(now - w.ms);
    const checks = await UptimeCheck.find({ projectId, checkedAt: { $gte: since } })
      .select('status responseTimeMs')
      .lean();

    if (checks.length === 0) {
      stats[w.key] = { uptimePercent: null, totalChecks: 0, avgResponseMs: null };
    } else {
      const healthy = checks.filter((c) => c.status === 'UP' || c.status === 'DEGRADED').length;
      const avgResponseMs = Math.round(
        checks.reduce((acc, c) => acc + (c.responseTimeMs || 0), 0) / checks.length
      );
      stats[w.key] = {
        uptimePercent: Number(((healthy / checks.length) * 100).toFixed(2)),
        totalChecks: checks.length,
        avgResponseMs
      };
    }
  }
  return stats;
}

module.exports = {
  performUptimeCheck,
  calculateUptimeStats,
  DEGRADED_THRESHOLD_MS
};
