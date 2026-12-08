const cron = require('node-cron');
const Project = require('../models/Project');
const { executeProjectScan } = require('./scanOrchestrator');
const { performUptimeCheck } = require('./uptimeService');
const { dispatchAlert } = require('./emailService');

let isRunningScanBatch = false;
const inFlightUptimeIds = new Set();

async function runScheduledScanBatch(frequency) {
  if (isRunningScanBatch) return;
  isRunningScanBatch = true;
  try {
    const dueProjects = await Project.find({
      schedule: frequency,
      latestStatus: { $ne: 'RUNNING' }
    });
    for (const proj of dueProjects) {
      try {
        console.log(`[ScanScheduler:${frequency}] Running scan for ${proj.name} (${proj.url})`);
        await executeProjectScan(proj);
      } catch (err) {
        proj.latestStatus = 'ERROR';
        await proj.save().catch(() => {});
        console.error(`[ScanScheduler:${frequency}] Failed for ${proj.name}:`, err.message);

        await dispatchAlert({
          userId: proj.userId,
          projectId: proj._id,
          eventType: 'SCHEDULED_FAILURE',
          subject: `[TestPilot Scheduler Error] ${frequency} scan failed for ${proj.name}`,
          title: `Scheduled ${frequency} monitoring run failed`,
          projectName: proj.name,
          targetUrl: proj.url,
          details: `Scheduled scan encountered an error: ${err.message}`,
          actionHint: 'Verify target website reachability and run a manual test in TestPilot.',
          dedupeKey: `SCHEDULED_FAILURE:${proj._id}:${frequency}`
        }).catch(() => {});
      }
    }
  } finally {
    isRunningScanBatch = false;
  }
}

async function runDueUptimeChecks() {
  const now = new Date();
  const dueProjects = await Project.find({
    uptimeIntervalMinutes: { $in: [5, 15, 30, 60] },
    $or: [
      { nextUptimeCheckAt: { $lte: now } },
      { nextUptimeCheckAt: null }
    ]
  });

  for (const proj of dueProjects) {
    const idStr = proj._id.toString();
    if (inFlightUptimeIds.has(idStr)) continue;
    inFlightUptimeIds.add(idStr);

    performUptimeCheck(proj)
      .then(({ check }) => {
        console.log(`[Uptime:${proj.uptimeIntervalMinutes}m] ${proj.name} -> ${check.status} (${check.responseTimeMs}ms)`);
      })
      .catch((err) => {
        console.error(`[Uptime] Error checking ${proj.name}:`, err.message);
      })
      .finally(() => {
        inFlightUptimeIds.delete(idStr);
      });
  }
}

function startScheduler() {
  cron.schedule('* * * * *', () => runDueUptimeChecks());
  cron.schedule('0 * * * *', () => runScheduledScanBatch('hourly'));
  cron.schedule('0 8 * * *', () => runScheduledScanBatch('daily'));
  console.log('TestPilot V3 Schedulers initialized (1m uptime ticker + hourly/daily scans)');
}

module.exports = { startScheduler, runDueUptimeChecks };
