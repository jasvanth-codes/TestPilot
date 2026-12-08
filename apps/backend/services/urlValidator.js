const dns = require('dns').promises;
const net = require('net');

function isPrivateOrReservedIP(ip) {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0) return true;
    if (a === 10) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:')) return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('::ffff:')) {
      const mappedV4 = lower.replace('::ffff:', '');
      if (net.isIPv4(mappedV4)) return isPrivateOrReservedIP(mappedV4);
    }
    return false;
  }
  return true;
}

async function validateTargetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw Object.assign(new Error('Please enter a website URL.'), { statusCode: 400 });
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw Object.assign(new Error('Invalid URL format. Include http:// or https://'), { statusCode: 400 });
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw Object.assign(new Error('Only HTTP and HTTPS URLs are allowed.'), { statusCode: 400 });
  }

  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('URLs containing embedded credentials are blocked.'), { statusCode: 400 });
  }

  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw Object.assign(new Error('Localhost and local network domains are blocked for security.'), { statusCode: 400 });
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIP(hostname)) {
      throw Object.assign(new Error('Private, loopback, or reserved IP addresses are blocked.'), { statusCode: 400 });
    }
    return parsed.toString();
  }

  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw Object.assign(new Error(`Could not resolve domain "${hostname}". Check spelling or internet connection.`), { statusCode: 400 });
  }

  if (!records || records.length === 0) {
    throw Object.assign(new Error(`No DNS records found for "${hostname}".`), { statusCode: 400 });
  }

  for (const rec of records) {
    if (isPrivateOrReservedIP(rec.address)) {
      throw Object.assign(new Error('Target domain resolves to a private or reserved IP address and was blocked.'), { statusCode: 400 });
    }
  }

  return parsed.toString();
}

module.exports = { validateTargetUrl, isPrivateOrReservedIP };
