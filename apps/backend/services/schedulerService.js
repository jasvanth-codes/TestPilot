const cron = require('node-cron');
const Project = require('../models/Project');
const { executeProjectScan } = require('./scanOrchestrator');

let isRunningBatch = false;

async function runScheduledBatch(frequency) {
  if (isRunningBatch) return;
  isRunningBatch = true;
  try {
    const dueProjects = await Project.find({
      schedule: frequency,
      latestStatus: { $ne: 'RUNNING' }
    });
    for (const proj of dueProjects) {
      try {
        console.log(`[Scheduler:${frequency}] Running scan for ${proj.name} (${proj.url})`);
        await executeProjectScan(proj);
      } catch (err) {
        proj.latestStatus = 'ERROR';
        await proj.save().catch(() => {});
        console.error(`[Scheduler:${frequency}] Failed for ${proj.name}:`, err.message);
      }
    }
  } finally {
    isRunningBatch = false;
  }
}

function startScheduler() {
  // Hourly job at minute 0
  cron.schedule('0 * * * *', () => runScheduledBatch('hourly'));
  // Daily job at 08:00 local time
  cron.schedule('0 8 * * *', () => runScheduledBatch('daily'));
  console.log('TestPilot Cron Scheduler initialized (hourly & daily checks active)');
}

module.exports = { startScheduler };
