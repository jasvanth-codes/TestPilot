require('dotenv').config();

async function req(path, options = {}, token = null) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`http://localhost:5000${path}`, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, body, contentType };
}

async function runQA() {
  require('./server');
  await new Promise((r) => setTimeout(r, 1500));

  console.log('--- TESTPILOT E2E QA SUITE ---');

  const health = await req('/api/health');
  console.log('1. Health Check:', health.status === 200 && health.body.dbState === 'connected' ? 'PASS' : 'FAIL', health.body);

  const auth = await req('/api/auth/demo', { method: 'POST' });
  const token = auth.body.token;
  console.log('2. Demo Account Auth:', auth.status === 200 && Boolean(token) ? 'PASS' : 'FAIL');

  const unsafeUrls = [
    'http://localhost:5000',
    'http://127.0.0.1:8080',
    'http://169.254.169.254/latest/meta-data/',
    'ftp://example.com',
    'not-a-valid-url'
  ];
  let blockedCount = 0;
  for (const badUrl of unsafeUrls) {
    const res = await req('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ name: 'Bad Target', url: badUrl })
    }, token);
    if (res.status === 400) blockedCount++;
  }
  console.log(`3. SSRF & Invalid URL Blocks (${blockedCount}/${unsafeUrls.length}):`, blockedCount === unsafeUrls.length ? 'PASS' : 'FAIL');

  const created = await req('/api/projects', {
    method: 'POST',
    body: JSON.stringify({ name: 'QA Verification Site', url: 'https://example.com' })
  }, token);
  const projectId = created.body.project?._id;
  console.log('4. Create Website Project:', created.status === 201 && Boolean(projectId) ? 'PASS' : 'FAIL');

  const run1 = await req(`/api/projects/${projectId}/run`, { method: 'POST' }, token);
  const run1Data = run1.body.testRun;
  console.log(
    '5. Playwright Run #1:',
    run1.status === 201 && run1Data?.checks?.length === 14 ? 'PASS' : 'FAIL',
    `Status=${run1Data?.overallStatus}, Checks=${run1Data?.checks?.length}`
  );

  const run2 = await req(`/api/projects/${projectId}/run`, { method: 'POST' }, token);
  const run2Data = run2.body.testRun;
  console.log(
    '6. Update Guard Diff (Run #2 vs Run #1):',
    run2.status === 201 && run2Data?.comparison?.hasPrevious === true ? 'PASS' : 'FAIL',
    `New=${run2Data?.comparison?.newlyDetected?.length}, Resolved=${run2Data?.comparison?.resolved?.length}, Unchanged=${run2Data?.comparison?.unchanged?.length}`
  );

  const pdfRes = await req(`/api/runs/${run2Data._id}/artifacts/pdf`, {}, token);
  const pngRes = await req(`/api/runs/${run2Data._id}/artifacts/desktop`, {}, token);
  console.log(
    '7. PDF & Screenshot Downloads:',
    pdfRes.status === 200 && pdfRes.body.byteLength > 1000 && pngRes.status === 200 ? 'PASS' : 'FAIL',
    `PDF=${pdfRes.body.byteLength}B, PNG=${pngRes.body.byteLength}B`
  );

  const dash = await req('/api/dashboard', {}, token);
  const issues = await req('/api/issues', {}, token);
  console.log(
    '8. Dashboard & Issues APIs:',
    dash.status === 200 && issues.status === 200 ? 'PASS' : 'FAIL',
    `Websites=${dash.body.stats?.totalWebsites}, Issues=${issues.body.issues?.length}`
  );

  const del = await req(`/api/projects/${projectId}`, { method: 'DELETE' }, token);
  console.log('9. Delete Project Cleanup:', del.status === 200 ? 'PASS' : 'FAIL');

  console.log('--- ALL E2E CHECKS COMPLETE ---');
  process.exit(0);
}

runQA().catch((err) => {
  console.error('QA Suite Error:', err);
  process.exit(1);
});
