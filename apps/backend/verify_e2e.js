require('dotenv').config();
process.env.PORT = '5008';

async function req(path, options = {}, token = null) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`http://localhost:5008${path}`, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return { status: res.status, body: await res.json(), contentType };
  }
  if (contentType.includes('text/csv') || contentType.includes('text/plain')) {
    return { status: res.status, body: await res.text(), contentType };
  }
  return { status: res.status, body: await res.arrayBuffer(), contentType };
}

async function runV3QA() {
  require('./server');
  await new Promise((r) => setTimeout(r, 1500));

  console.log('====================================================');
  console.log('   TESTPILOT V3 - MASTER END-TO-END QA SUITE');
  console.log('====================================================');

  const health = await req('/api/health');
  console.log('1. Backend & MongoDB Health:', health.status === 200 && health.body.dbState === 'connected' ? 'PASS' : 'FAIL');

  const auth = await req('/api/auth/demo', { method: 'POST' });
  const token = auth.body.token;
  const viewerEmail = `v3_viewer_${Date.now()}@testpilot.local`;
  const viewerReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'V3 Viewer', email: viewerEmail, password: 'Password123!' })
  });
  const viewerToken = viewerReg.body.token;
  console.log('2. Authentication & Collaborator Registration:', Boolean(token && viewerToken) ? 'PASS' : 'FAIL');

  const badTargets = ['http://127.0.0.1:5008', 'http://169.254.169.254/latest/meta-data/', 'ftp://example.com'];
  let blocked = 0;
  for (const url of badTargets) {
    const r = await req('/api/projects', { method: 'POST', body: JSON.stringify({ name: 'SSRF', url }) }, token);
    if (r.status === 400) blocked++;
  }
  console.log(`3. SSRF & Scheme Blocking (${blocked}/${badTargets.length}):`, blocked === badTargets.length ? 'PASS' : 'FAIL');

  await req('/api/subscription/plan', { method: 'POST', body: JSON.stringify({ plan: 'Pro', billingCycle: 'monthly' }) }, token);
  const subCheck = await req('/api/subscription', {}, token);
  console.log('4. SaaS Subscription & Quotas:', subCheck.status === 200 && subCheck.body.subscription?.plan === 'Pro' ? 'PASS' : 'FAIL');

  const created = await req('/api/projects', {
    method: 'POST',
    body: JSON.stringify({ name: 'TestPilot V3 E2E Target', url: 'https://example.com' })
  }, token);
  const projectId = created.body.project._id;

  const intervalRes = await req(`/api/uptime/projects/${projectId}/interval`, {
    method: 'PATCH',
    body: JSON.stringify({ intervalMinutes: 5 })
  }, token);
  const pingRes = await req(`/api/uptime/projects/${projectId}/ping`, { method: 'POST' }, token);
  console.log(
    '5. Uptime Monitoring (5m Schedule + Ping):',
    intervalRes.status === 200 && pingRes.status === 201 && ['UP', 'DEGRADED'].includes(pingRes.body.check?.status) ? 'PASS' : 'FAIL',
    `(${pingRes.body.check?.status}, ${pingRes.body.check?.responseTimeMs}ms)`
  );

  const alertRes = await req('/api/notifications/test', { method: 'POST' }, token);
  console.log('6. Smart Email Notification Dispatch:', alertRes.status === 201 ? 'PASS' : 'FAIL');

  const scanRes = await req(`/api/projects/${projectId}/run`, { method: 'POST' }, token);
  const runData = scanRes.body.testRun;
  const pdfRes = await req(`/api/runs/${runData._id}/artifacts/pdf`, {}, token);
  const visualHist = await req(`/api/visual/projects/${projectId}`, {}, token);
  console.log(
    '7. 24-Check Playwright Scan + PDF + Visual Baseline:',
    scanRes.status === 201 &&
      runData?.checks?.length === 24 &&
      pdfRes.status === 200 &&
      visualHist.body.comparisons?.length >= 1
      ? 'PASS'
      : 'FAIL',
    `Checks=${runData?.checks?.length}, Visual=${visualHist.body.comparisons?.[0]?.overallVisualStatus}`
  );

  const aiRes = await req('/api/ai/analyze', {
    method: 'POST',
    body: JSON.stringify({
      checkKey: 'js_console_errors',
      title: 'Console Error Verification',
      evidence: 'TypeError at https://example.com/app?token=secret999'
    })
  }, token);
  console.log(
    '8. AI Bug Analyzer & Secret Redaction:',
    aiRes.status === 201 && !aiRes.body.analysis?.sanitizedEvidence?.includes('secret999') ? 'PASS' : 'FAIL'
  );

  const analyticsRes = await req('/api/analytics/overview?range=30d', {}, token);
  const csvRes = await req('/api/analytics/export?format=csv&range=30d', {}, token);
  console.log(
    '9. Health Analytics Score & CSV Export:',
    analyticsRes.status === 200 && typeof analyticsRes.body.healthScore?.overallScore === 'number' && csvRes.status === 200 ? 'PASS' : 'FAIL',
    `Score=${analyticsRes.body.healthScore?.overallScore}/100`
  );

  await req(`/api/team/projects/${projectId}/members`, {
    method: 'POST',
    body: JSON.stringify({ email: viewerEmail, memberRole: 'Viewer' })
  }, token);
  const viewerRead = await req(`/api/projects/${projectId}`, {}, viewerToken);
  const viewerDeleteBlock = await req(`/api/projects/${projectId}`, { method: 'DELETE' }, viewerToken);
  console.log(
    '10. Team Collaboration & Viewer RBAC Block:',
    viewerRead.status === 200 && viewerDeleteBlock.status === 403 ? 'PASS' : 'FAIL'
  );

  const delProj = await req(`/api/projects/${projectId}`, { method: 'DELETE' }, token);
  const User = require('./models/User');
  const Subscription = require('./models/Subscription');
  await Subscription.deleteMany({ userId: viewerReg.body.user.id });
  await User.deleteOne({ _id: viewerReg.body.user.id });
  console.log('11. Cleanup Test Resources:', delProj.status === 200 ? 'PASS' : 'FAIL');

  console.log('====================================================');
  console.log('   ALL 11 TESTPILOT V3 E2E CHECKS COMPLETE');
  console.log('====================================================');
  process.exit(0);
}

runV3QA().catch((err) => {
  console.error('V3 QA Suite Error:', err);
  process.exit(1);
});