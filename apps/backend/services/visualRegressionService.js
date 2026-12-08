const fs = require('fs');
const path = require('path');
const VisualBaseline = require('../models/VisualBaseline');
const VisualComparison = require('../models/VisualComparison');

function getScreenshotsDir() {
  const engineDir = process.env.ENGINE_DIR || path.resolve(__dirname, '../../engine');
  return path.join(engineDir, 'screenshots');
}

function getBaselinesDir() {
  const dir = path.join(getScreenshotsDir(), 'baselines');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function approveBaselineFromRun({ userId, projectId, run }) {
  const screenshotsDir = getScreenshotsDir();
  const baselinesDir = getBaselinesDir();

  let desktopBaselineFile = null;
  let mobileBaselineFile = null;

  if (run.desktopScreenshot) {
    const srcDesk = path.join(screenshotsDir, path.basename(run.desktopScreenshot));
    if (fs.existsSync(srcDesk)) {
      desktopBaselineFile = `${projectId}_baseline_desktop.png`;
      fs.copyFileSync(srcDesk, path.join(baselinesDir, desktopBaselineFile));
    }
  }

  if (run.mobileScreenshot) {
    const srcMob = path.join(screenshotsDir, path.basename(run.mobileScreenshot));
    if (fs.existsSync(srcMob)) {
      mobileBaselineFile = `${projectId}_baseline_mobile.png`;
      fs.copyFileSync(srcMob, path.join(baselinesDir, mobileBaselineFile));
    }
  }

  const baseline = await VisualBaseline.findOneAndUpdate(
    { projectId },
    {
      userId,
      projectId,
      desktopBaselineFile,
      mobileBaselineFile,
      approvedFromRunId: run._id,
      approvedAt: new Date()
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return baseline;
}

async function recordVisualComparison({ userId, projectId, run, engineVisualResult }) {
  let baseline = await VisualBaseline.findOne({ projectId });

  // If no baseline has ever been initialized, seed initial baseline once;
  // subsequent runs NEVER overwrite an approved baseline automatically.
  if (!baseline) {
    baseline = await approveBaselineFromRun({ userId, projectId, run });
    return VisualComparison.create({
      userId,
      projectId,
      testRunId: run._id,
      overallVisualStatus: 'BASELINE_INITIALIZED',
      desktop: {
        status: 'NO_BASELINE',
        diffPercent: 0,
        thresholdPercent: baseline.thresholdPercent,
        baselineFile: baseline.desktopBaselineFile,
        currentFile: run.desktopScreenshot,
        note: 'Initial baseline captured and approved automatically on first run.'
      },
      mobile: {
        status: 'NO_BASELINE',
        diffPercent: 0,
        thresholdPercent: baseline.thresholdPercent,
        baselineFile: baseline.mobileBaselineFile,
        currentFile: run.mobileScreenshot,
        note: 'Initial mobile baseline captured on first run.'
      }
    });
  }

  const dRes = engineVisualResult?.desktop || {};
  const mRes = engineVisualResult?.mobile || {};

  const desktopStatus = dRes.status || 'PASS';
  const mobileStatus = mRes.status || 'PASS';
  const overallVisualStatus =
    desktopStatus === 'DIFF_DETECTED' || mobileStatus === 'DIFF_DETECTED'
      ? 'DIFF_DETECTED'
      : 'PASS';

  return VisualComparison.create({
    userId,
    projectId,
    testRunId: run._id,
    overallVisualStatus,
    desktop: {
      status: desktopStatus,
      diffPercent: dRes.diff_percent ?? 0,
      thresholdPercent: dRes.threshold_percent ?? baseline.thresholdPercent,
      changedPixels: dRes.changed_pixels ?? 0,
      totalPixels: dRes.total_pixels ?? 0,
      baselineFile: baseline.desktopBaselineFile,
      currentFile: run.desktopScreenshot,
      diffFile: dRes.diff_file || null,
      changedRegionsCount: Array.isArray(dRes.changed_regions) ? dRes.changed_regions.length : 0,
      note: dRes.note || ''
    },
    mobile: {
      status: mobileStatus,
      diffPercent: mRes.diff_percent ?? 0,
      thresholdPercent: mRes.threshold_percent ?? baseline.thresholdPercent,
      changedPixels: mRes.changed_pixels ?? 0,
      totalPixels: mRes.total_pixels ?? 0,
      baselineFile: baseline.mobileBaselineFile,
      currentFile: run.mobileScreenshot,
      diffFile: mRes.diff_file || null,
      changedRegionsCount: Array.isArray(mRes.changed_regions) ? mRes.changed_regions.length : 0,
      note: mRes.note || ''
    }
  });
}

module.exports = {
  getScreenshotsDir,
  getBaselinesDir,
  approveBaselineFromRun,
  recordVisualComparison
};
