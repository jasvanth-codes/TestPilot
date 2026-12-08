const mongoose = require('mongoose');
const Subscription = require('../models/Subscription');
const Project = require('../models/Project');
const TestRun = require('../models/TestRun');

const PLAN_LIMITS = {
  Free: {
    name: 'Free Starter',
    priceMonthlyUsd: 0,
    maxProjects: 3,
    minUptimeIntervalMinutes: 30,
    maxMonthlyScans: 25,
    maxTeamMembersPerProject: 2,
    aiAnalysisEnabled: true,
    visualRegressionEnabled: true
  },
  Pro: {
    name: 'Pro Agency',
    priceMonthlyUsd: 29,
    maxProjects: 25,
    minUptimeIntervalMinutes: 5,
    maxMonthlyScans: 500,
    maxTeamMembersPerProject: 15,
    aiAnalysisEnabled: true,
    visualRegressionEnabled: true
  }
};

function getMonthWindow() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0));
  return { start, end };
}

async function getOrCreateSubscription(userId) {
  const uid = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : userId;
  let sub = await Subscription.findOne({ userId: uid });
  if (!sub) {
    const { start, end } = getMonthWindow();
    sub = await Subscription.create({
      userId: uid,
      plan: 'Free',
      billingStatus: 'active',
      currentPeriodStart: start,
      currentPeriodEnd: end
    });
  }
  return sub;
}

async function getUsageAndLimits(userId) {
  const uid = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : userId;
  const sub = await getOrCreateSubscription(uid);
  const limits = PLAN_LIMITS[sub.plan] || PLAN_LIMITS.Free;
  const { start, end } = getMonthWindow();

  const [ownedProjectsCount, monthlyScansUsed] = await Promise.all([
    Project.countDocuments({ userId: uid }),
    TestRun.countDocuments({ userId: uid, createdAt: { $gte: start,$lt: end } })
  ]);

  return {
    subscription: sub,
    limits,
    usage: {
      projectsUsed: ownedProjectsCount,
      projectsLimit: limits.maxProjects,
      monthlyScansUsed,
      monthlyScansLimit: limits.maxMonthlyScans,
      minUptimeIntervalMinutes: limits.minUptimeIntervalMinutes,
      periodStart: start.toISOString(),
      periodEnd: end.toISOString()
    },
    availablePlans: PLAN_LIMITS
  };
}

async function assertCanCreateProject(userId) {
  const { limits, usage, subscription } = await getUsageAndLimits(userId);
  if (usage.projectsUsed >= limits.maxProjects) {
    throw Object.assign(
      new Error(`Plan limit reached (${usage.projectsUsed}/${limits.maxProjects} websites on ${subscription.plan} plan). Upgrade to Pro to monitor more websites.`),
      { statusCode: 403 }
    );
  }
}

async function assertCanUseUptimeInterval(userId, intervalMinutes) {
  if (intervalMinutes === 0) return;
  const { limits, subscription } = await getUsageAndLimits(userId);
  if (intervalMinutes < limits.minUptimeIntervalMinutes) {
    throw Object.assign(
      new Error(`${intervalMinutes}-minute uptime checks require the Pro plan (your ${subscription.plan} plan minimum is ${limits.minUptimeIntervalMinutes} minutes).`),
      { statusCode: 403 }
    );
  }
}

async function assertCanRunScan(userId) {
  const { limits, usage, subscription } = await getUsageAndLimits(userId);
  if (usage.monthlyScansUsed >= limits.maxMonthlyScans) {
    throw Object.assign(
      new Error(`Monthly scan quota reached (${usage.monthlyScansUsed}/${limits.maxMonthlyScans} scans on ${subscription.plan} plan). Upgrade to Pro for 500 monthly scans.`),
      { statusCode: 403 }
    );
  }
}

module.exports = {
  PLAN_LIMITS,
  getOrCreateSubscription,
  getUsageAndLimits,
  assertCanCreateProject,
  assertCanUseUptimeInterval,
  assertCanRunScan
};
