const { sanitizeForAi } = require('./aiSanitizer');

const KNOWLEDGE_BASE = {
  broken_internal_links: {
    severity: 'High',
    summary: 'One or more internal navigation links return HTTP 404/error responses.',
    explanation: 'Visitors or search crawlers clicking internal links on your page are hitting missing routes or moved pages, which hurts user trust and search indexing.',
    causes: [
      'A page slug or route was renamed without adding a 301 redirect.',
      'A relative href path is missing a leading slash or points to an unpublished route.',
      'Dynamic content cards reference deleted or draft database records.'
    ],
    solutions: [
      'Update the broken <a href="..."> target to the active route.',
      'Configure a server or SPA fallback redirect for legacy URLs.',
      'Add automated link checks to your pre-deployment CI pipeline.'
    ],
    steps: [
      'Open the failing URL shown in the evidence directly in a browser.',
      'Search your frontend router or templates for the broken path string.',
      'Fix the link target or add a redirect, then re-run TestPilot.'
    ]
  },
  broken_images: {
    severity: 'High',
    summary: 'Rendered <img> elements failed to load (naturalWidth = 0).',
    explanation: 'The browser requested an image asset, but the file was missing, blocked by CORS/permissions, or returned an invalid format.',
    causes: [
      'Incorrect relative asset path or case-sensitivity mismatch on Linux hosting.',
      'External CDN or cloud storage bucket link expired or lacks public read access.',
      'Image upload failed or saved a null/broken URL string in the database.'
    ],
    solutions: [
      'Verify the exact image filename and case in your public/assets directory.',
      'Add an onError fallback image handler on UI components.',
      'Ensure external image hosts allow cross-origin image embedding.'
    ],
    steps: [
      'Inspect the failing image URL in Chrome DevTools -> Network -> Img tab.',
      'Check the HTTP status code (404 Not Found vs 403 Forbidden).',
      'Restore the missing asset or update the image URL and re-test.'
    ]
  },
  js_console_errors: {
    severity: 'High',
    summary: 'Uncaught JavaScript runtime or console.error exceptions occurred during page load.',
    explanation: 'Client-side scripts threw an unhandled error while rendering or fetching data, which can freeze buttons, forms, or dynamic sections.',
    causes: [
      'Accessing a property on null or undefined API response data.',
      'A third-party script or analytics snippet failed to initialize.',
      'CORS or JSON parsing error when calling a backend endpoint.'
    ],
    solutions: [
      'Use optional chaining (?.) and default empty arrays/objects when reading API responses.',
      'Wrap async API calls in try/catch blocks with user-friendly fallback states.',
      'Fix any missing environment variables or third-party script URLs.'
    ],
    steps: [
      'Open Browser DevTools -> Console and reproduce the page load.',
      'Click the stack trace file and line number to locate the throwing expression.',
      'Add null guards and verify zero console errors remain.'
    ]
  },
  https_mixed_content: {
    severity: 'Critical',
    summary: 'Insecure HTTP protocol or mixed-content subresources detected.',
    explanation: 'Serving a site over plain HTTP or loading http:// scripts/images inside an HTTPS page exposes traffic to interception and triggers browser security warnings.',
    causes: [
      'SSL/TLS certificate is not enforced with an automatic HTTP-to-HTTPS redirect.',
      'Hardcoded http:// URLs remain in image, script, or stylesheet tags.'
    ],
    solutions: [
      'Enable automatic HTTPS enforcement on your hosting provider or reverse proxy.',
      'Replace all hardcoded http:// asset links with https:// or protocol-relative paths.'
    ],
    steps: [
      'Check DevTools -> Security and Console for mixed-content warnings.',
      'Search your codebase for "http://" and upgrade external resource links to "https://".'
    ]
  },
  exposed_secret_scan: {
    severity: 'Critical',
    summary: 'Potential secret key or credential pattern detected in public client markup.',
    explanation: 'Sensitive API secrets or database connection URIs visible in public HTML or frontend bundles can be extracted by anyone inspecting page source.',
    causes: [
      'A private backend secret was accidentally placed in a frontend VITE_/REACT_APP_ variable.',
      'A credential string was hardcoded in a template or inline script.'
    ],
    solutions: [
      'Immediately revoke and rotate the exposed key in your provider dashboard.',
      'Move the secret to server-side environment variables and proxy requests through your backend.'
    ],
    steps: [
      'Locate the matched pattern in your build bundle or HTML template.',
      'Rotate the credential, remove it from client code, and redeploy.'
    ]
  }
};

function buildLocalFallbackAnalysis({ checkKey, title, description, sanitizedEvidence, currentSeverity }) {
  const preset = KNOWLEDGE_BASE[checkKey];
  if (preset) {
    return {
      providerUsed: 'local-diagnostic-engine',
      isFallback: true,
      suggestedSeverity: preset.severity,
      shortSummary: preset.summary,
      plainEnglishExplanation: preset.explanation,
      possibleRootCauses: preset.causes,
      practicalSolutions: preset.solutions,
      debuggingSteps: preset.steps
    };
  }

  const normalizedSeverity = ['Critical', 'High', 'Medium', 'Low'].includes(currentSeverity)
    ? currentSeverity
    : 'Medium';

  return {
    providerUsed: 'local-diagnostic-engine',
    isFallback: true,
    suggestedSeverity: normalizedSeverity,
    shortSummary: `Automated check "${title}" reported an issue requiring review.`,
    plainEnglishExplanation:
      description ||
      `The inspection engine detected abnormal behavior for "${title}". Review the sanitized evidence to confirm the affected element or header.`,
    possibleRootCauses: [
      'Missing or misconfigured HTML metadata, accessibility attribute, or HTTP response header.',
      'Slow server response time, unoptimized media assets, or layout shift during initial render.',
      'Recent deployment changed page structure or API behavior.'
    ],
    practicalSolutions: [
      `Apply the check recommendation for "${title}" in your frontend or server configuration.`,
      'Verify the fix across both desktop (1440px) and mobile (390px) viewports.',
      'Re-run TestPilot inspection to confirm the issue transitions to Resolved.'
    ],
    debuggingSteps: [
      `Inspect the recorded evidence: ${sanitizedEvidence || 'See TestPilot run report.'}`,
      'Reproduce the condition locally in Chrome DevTools (Network / Elements / Lighthouse).',
      'Deploy the patch and trigger a verification scan.'
    ]
  };
}

async function callExternalAiProvider(promptPayload) {
  const provider = (process.env.AI_PROVIDER || '').toLowerCase();

  if (provider === 'openai' && process.env.OPENAI_API_KEY) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a senior web QA engineer. Return valid JSON with keys: suggestedSeverity (Critical|High|Medium|Low), shortSummary, plainEnglishExplanation, possibleRootCauses (array of 3 strings), practicalSolutions (array of 3 strings), debuggingSteps (array of 3 strings).'
          },
          { role: 'user', content: JSON.stringify(promptPayload) }
        ]
      })
    });
    if (!res.ok) throw new Error(`OpenAI API HTTP ${res.status}`);
    const data = await res.json();
    const parsed = JSON.parse(data.choices[0].message.content);
    return { providerUsed: `openai:${process.env.OPENAI_MODEL || 'gpt-4o-mini'}`, isFallback: false, ...parsed };
  }

  if (provider === 'gemini' && process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text:
                  'Analyze this sanitized website QA issue and respond ONLY with raw JSON containing keys: suggestedSeverity (Critical|High|Medium|Low), shortSummary, plainEnglishExplanation, possibleRootCauses (array), practicalSolutions (array), debuggingSteps (array).\n' +
                  JSON.stringify(promptPayload)
              }
            ]
          }
        ],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
      })
    });
    if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
    const data = await res.json();
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);
    return { providerUsed: `gemini:${model}`, isFallback: false, ...parsed };
  }

  return null;
}

async function analyzeIssuePayload({ checkKey = 'custom', title, description = '', evidence = '', severity = 'Medium' }) {
  const sanitizedEvidence = sanitizeForAi(evidence);
  const sanitizedDescription = sanitizeForAi(description);

  const safePrompt = {
    checkKey,
    title: String(title || 'Website Issue').slice(0, 140),
    description: sanitizedDescription,
    evidence: sanitizedEvidence,
    reportedSeverity: severity
  };

  try {
    const externalResult = await callExternalAiProvider(safePrompt);
    if (externalResult && externalResult.shortSummary) {
      return {
        sanitizedEvidence,
        providerUsed: externalResult.providerUsed,
        isFallback: false,
        suggestedSeverity: ['Critical', 'High', 'Medium', 'Low'].includes(externalResult.suggestedSeverity)
          ? externalResult.suggestedSeverity
          : 'Medium',
        shortSummary: String(externalResult.shortSummary),
        plainEnglishExplanation: String(externalResult.plainEnglishExplanation || ''),
        possibleRootCauses: Array.isArray(externalResult.possibleRootCauses) ? externalResult.possibleRootCauses.slice(0, 5) : [],
        practicalSolutions: Array.isArray(externalResult.practicalSolutions) ? externalResult.practicalSolutions.slice(0, 5) : [],
        debuggingSteps: Array.isArray(externalResult.debuggingSteps) ? externalResult.debuggingSteps.slice(0, 5) : []
      };
    }
  } catch (err) {
    console.warn('[AI Analyzer] External provider unavailable, using local diagnostic fallback:', err.message);
  }

  const fallback = buildLocalFallbackAnalysis({
    checkKey,
    title: safePrompt.title,
    description: sanitizedDescription,
    sanitizedEvidence,
    currentSeverity: severity
  });

  return { sanitizedEvidence, ...fallback };
}

module.exports = { analyzeIssuePayload };
