const mongoose = require('mongoose');
const Project = require('../models/Project');
const TestRun = require('../models/TestRun');
const Issue = require('../models/Issue');
const { validateTargetUrl } = require('./urlValidator');
const { executePlaywrightScan } = require('./runnerService');

function computeUpdateGuard(previousRun, currentChecks) {
  if (!previousRun) {
    return {
      hasPrevious: false,
      previousRunId: null,
      newlyDetected: [],
      resolved: [],
      unchanged: []
    };
  }

  const prevFailures = new Map();
  for (const c of previousRun.checks || []) {
    if (c.status === 'FAIL' || c.status === 'WARNING') {
      prevFailures.set(c.key, c);
    }
  }

  const currFailures = new Map();
  for (const c of currentChecks || []) {
    if (c.status === 'FAIL' || c.status === 'WARNING') {
      currFailures.set(c.key, c);
    }
  }

  const newlyDetected = [];
  const unchanged = [];
  const resolved = [];

  for (const [key, curr] of currFailures.entries()) {
    if (prevFailures.has(key)) {
      unchanged.push({ key, name: curr.name, severity: curr.severity, evidence: curr.evidence });
    } else {
      newlyDetected.push({ key, name: curr.name, severity: curr.severity, evidence: curr.evidence });
    }
  }

  for (const [key, prev] of prevFailures.entries()) {
    if (!currFailures.has(key)) {
      resolved.push({ key, name: prev.name, severity: prev.severity });
    }
  }

  return {
    hasPrevious: true,
    previousRunId: previousRun._id,
    newlyDetected,
    resolved,
    unchanged
  };
}

async function executeProjectScan(project) {
  const safeUrl = await validateTargetUrl(project.url);

  project.latestStatus = 'RUNNING';
  await project.save();

  const previousRun = await TestRun.findOne({ projectId: project._id, userId: project.userId }).sort({ createdAt: -1 });
  const runObjectId = new mongoose.Types.ObjectId();

  const engineResult = await executePlaywrightScan({
    url: safeUrl,
    projectName: project.name,
    runId: runObjectId.toString()
  });

  const comparison = computeUpdateGuard(previousRun, engineResult.checks || []);

  const testRun = await TestRun.create({
    _id: runObjectId,
    userId: project.userId,
    projectId: project._id,
    targetUrl: safeUrl,
    finalUrl: engineResult.final_url || safeUrl,
    overallStatus: engineResult.overall_status || 'FAIL',
    durationMs: engineResult.duration_ms || 0,
    summary: engineResult.summary || { passed: 0, failed: 0, warnings: 0, info: 0, total: 0 },
    checks: engineResult.checks || [],
    desktopScreenshot: engineResult.desktop_screenshot || null,
    mobileScreenshot: engineResult.mobile_screenshot || null,
    pdfReportFile: engineResult.pdf_report || null,
    jsonReportFile: `${runObjectId.toString()}.json`,
    comparison,
    limitationsNote: engineResult.limitations_note || ''
  });

  const activeKeys = new Set();
  for (const check of testRun.checks) {
    if (check.status === 'FAIL' || check.status === 'WARNING') {
      activeKeys.add(check.key);
      const existingIssue = await Issue.findOne({ projectId: project._id, checkKey: check.key });
      if (existingIssue) {
        existingIssue.latestRunId = testRun._id;
        existingIssue.title = check.name;
        existingIssue.severity = check.severity;
        existingIssue.status = 'Open';
        existingIssue.description = check.description;
        existingIssue.evidence = check.evidence;
        existingIssue.recommendation = check.recommendation || '';
        existingIssue.screenshotFile = testRun.desktopScreenshot;
        existingIssue.occurrences += 1;
        existingIssue.lastDetectedAt = new Date();
        await existingIssue.save();
      } else {
        await Issue.create({
          userId: project.userId,
          projectId: project._id,
          latestRunId: testRun._id,
          checkKey: check.key,
          title: check.name,
          severity: check.severity,
          status: 'Open',
          description: check.description,
          evidence: check.evidence,
          recommendation: check.recommendation || '',
          screenshotFile: testRun.desktopScreenshot
        });
      }
    }
  }

  const openProjectIssues = await Issue.find({ projectId: project._id, status: 'Open' });
  for (const iss of openProjectIssues) {
    if (!activeKeys.has(iss.checkKey)) {
      iss.status = 'Resolved';
      await iss.save();
    }
  }

  project.latestStatus = testRun.overallStatus;
  project.lastTestedAt = testRun.createdAt;
  project.latestSummary = testRun.summary;
  await project.save();

  return { testRun, project };
}

module.exports = { executeProjectScan, computeUpdateGuard };
