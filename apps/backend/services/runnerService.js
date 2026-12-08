const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

function executePlaywrightScan({
  url,
  projectName,
  runId,
  baselineDesktopPath = '',
  baselineMobilePath = '',
  diffThreshold = 1.0,
  maskSelectors = []
}) {
  return new Promise((resolve, reject) => {
    const pythonPath = process.env.PYTHON_PATH || 'python';
    const engineDir = process.env.ENGINE_DIR || path.resolve(__dirname, '../../engine');
    const scriptPath = path.join(engineDir, 'main.py');

    const args = [
      scriptPath,
      '--url', url,
      '--project', projectName,
      '--run-id', String(runId),
      '--diff-threshold', String(diffThreshold)
    ];

    if (baselineDesktopPath) {
      args.push('--baseline-desktop', baselineDesktopPath);
    }
    if (baselineMobilePath) {
      args.push('--baseline-mobile', baselineMobilePath);
    }
    if (Array.isArray(maskSelectors) && maskSelectors.length > 0) {
      args.push('--mask-selectors', maskSelectors.join(','));
    }

    execFile(
      pythonPath,
      args,
      {
        cwd: engineDir,
        timeout: 95000,
        maxBuffer: 5 * 1024 * 1024,
        windowsHide: true
      },
      (error, stdout, stderr) => {
        const jsonPath = path.join(engineDir, 'reports', `${runId}.json`);
        if (fs.existsSync(jsonPath)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
            return resolve(parsed);
          } catch (parseErr) {
            return reject(new Error(`Failed to parse engine JSON output: ${parseErr.message}`));
          }
        }

        if (error) {
          const detail = (stderr || stdout || error.message || '').trim();
          return reject(new Error(`Testing engine failed: ${detail.slice(0, 400)}`));
        }

        reject(new Error('Testing engine finished without generating a report file.'));
      }
    );
  });
}

module.exports = { executePlaywrightScan };
