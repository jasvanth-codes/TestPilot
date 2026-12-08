function sanitizeForAi(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';

  let clean = rawText;

  // Strip query parameters from http/https URLs so tokens/session IDs are never sent
  clean = clean.replace(/(https?:\/\/[^\s"'<>?]+)\?[^\s"'<>]*/gi, '$1?[REDACTED_QUERY]');

  // Redact Bearer tokens, JWTs, API keys, and connection strings
  clean = clean.replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]');
  clean = clean.replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[REDACTED_JWT]');
  clean = clean.replace(/(sk_live_|sk_test_|AKIA|AIza)[0-9A-Za-z\-_]{12,}/g, '[REDACTED_KEY]');
  clean = clean.replace(/mongodb(\+srv)?:\/\/[^\s"'<>]+/gi, 'mongodb://[REDACTED_URI]');

  // Redact email addresses and password/secret assignments
  clean = clean.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]');
  clean = clean.replace(/(password|passwd|secret|token|api_key|apikey|cookie)\s*[:=]\s*["']?[^\s"',;]+/gi, '$1=[REDACTED]');

  return clean.slice(0, 1500);
}

module.exports = { sanitizeForAi };
