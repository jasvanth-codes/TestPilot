const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Project = require('../models/Project');
const TestRun = require('../models/TestRun');
const Issue = require('../models/Issue');
const VisualBaseline = require('../models/VisualBaseline');
const { validateTargetUrl } = require('./urlValidator');
const { executePlaywrightScan } = require('./runnerService');
const { dispatchAlert } = require('./emailService');
const { getBaselinesDir, recordVisualComparison } = require('./visualRegressionService');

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
  const existingBaseline = await VisualBaseline.findOne({ projectId: project._id }).lean();
  const runObjectId = new mongoose.Types.ObjectId();

  let baselineDesktopPath = '';
  let baselineMobilePath = '';
  if (existingBaseline) {
    const bDir = getBaselinesDir();
    if (existingBaseline.desktopBaselineFile) {
      const pDesk = path.join(bDir, existingBaseline.desktopBaselineFile);
      if (fs.existsSync(pDesk)) baselineDesktopPath = pDesk;
    }
    if (existingBaseline.mobileBaselineFile) {
      const pMob = path.join(bDir, existingBaseline.mobileBaselineFile);
      if (fs.existsSync(pMob)) baselineMobilePath = pMob;
    }
  }

  const engineResult = await executePlaywrightScan({
    url: safeUrl,
    projectName: project.name,
    runId: runObjectId.toString(),
    baselineDesktopPath,
    baselineMobilePath,
    diffThreshold: existingBaseline?.thresholdPercent ?? 1.0,
    maskSelectors: existingBaseline?.maskSelectors || []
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

  const visualComparison = await recordVisualComparison({
    userId: project.userId,
    projectId: project._id,
    run: testRun,
    engineVisualResult: engineResult.visual_regression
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

        if (existingIssue.occurrences >= 3) {
          await dispatchAlert({
            userId: project.userId,
            projectId: project._id,
            eventType: 'REPEATED_ISSUE',
            subject: `[TestPilot Repeated Issue] ${check.name} (${existingIssue.occurrences}x) on ${project.name}`,
            title: `Repeated Defect Detected (${existingIssue.occurrences} occurrences): ${check.name}`,
            projectName: project.name,
            targetUrl: safeUrl,
            details: `${check.description} Evidence: ${check.evidence}`,
            actionHint: check.recommendation || 'Review recurring issue in the Issues register.',
            dedupeKey: `REPEATED_ISSUE:${project._id}:${check.key}`
          }).catch(() => {});
        }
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

        if (check.severity === 'Critical') {
          await dispatchAlert({
            userId: project.userId,
            projectId: project._id,
            eventType: 'NEW_CRITICAL_ISSUE',
            subject: `[TestPilot Critical] ${check.name} detected on ${project.name}`,
            title: `New Critical Issue: ${check.name}`,
            projectName: project.name,
            targetUrl: safeUrl,
            details: `${check.description} Evidence: ${check.evidence}`,
            actionHint: check.recommendation || 'Immediate investigation recommended.',
            dedupeKey: `CRITICAL_ISSUE:${project._id}:${check.key}`
          }).catch(() => {});
        }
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

  return { testRun, project, visualComparison };
}

module.exports = { executeProjectScan, computeUpdateGuard };
