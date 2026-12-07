import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SECRETS_PATH = path.resolve(__dirname, '../data/.secrets.json');

export const SESSION_COOKIE_NAME = 'semerkand_sid';

// ==========================================
// 1. CSPRNG JWT SECRET MANAGEMENT
// ==========================================
let cachedJwtSecret = null;

export function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32) {
    return process.env.JWT_SECRET;
  }
  if (cachedJwtSecret) return cachedJwtSecret;

  fs.mkdirSync(path.dirname(SECRETS_PATH), { recursive: true });
  if (fs.existsSync(SECRETS_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(SECRETS_PATH, 'utf-8'));
      if (typeof parsed.jwtSecret === 'string' && parsed.jwtSecret.length >= 64) {
        cachedJwtSecret = parsed.jwtSecret;
        return cachedJwtSecret;
      }
    } catch {
      // Regenerate if corrupted
    }
  }

  const secret = crypto.randomBytes(64).toString('hex');
  fs.writeFileSync(SECRETS_PATH, JSON.stringify({ jwtSecret: secret }, null, 2), {
    encoding: 'utf-8',
    mode: 0o600,
  });
  cachedJwtSecret = secret;
  return cachedJwtSecret;
}

// ==========================================
// 2. COOKIE PARSER & SECURE COOKIE BUILDER
// ==========================================
export function parseCookies(cookieHeader = '') {
  const out = Object.create(null);
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key && key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isSecureRequest(req) {
  const xfProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return process.env.NODE_ENV === 'production' && (req.secure || xfProto === 'https');
}

export function setSessionCookie(req, res, token) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/api',
    `Max-Age=${8 * 60 * 60}`, // 8 hours
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req, res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Strict',
    'Path=/api',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

// ==========================================
// 3. SECURITY HEADERS MIDDLEWARE
// ==========================================
export function securityHeadersMiddleware(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

  if (isSecureRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Never cache auth or admin API responses
  if (req.path.startsWith('/api/auth/') || req.path.startsWith('/api/admin/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }

  // Strict CSP for HTML / API responses (skip /uploads which sets its own strict CSP)
  if (!req.path.startsWith('/uploads/')) {
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https: http:",
      "connect-src 'self' https: http: ws: wss:",
      "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
    res.setHeader('Content-Security-Policy', csp);
  }

  next();
}

// ==========================================
// 4. CSRF / ORIGIN PROTECTION MIDDLEWARE
// ==========================================
export function csrfProtectionMiddleware(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }
  if (!req.path.startsWith('/api/')) {
    return next();
  }

  // Require custom header (cannot be sent cross-origin without explicit CORS preflight approval)
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith !== 'XMLHttpRequest') {
    return res.status(403).json({ error: 'Geçersiz istek kaynağı (CSRF koruması).' });
  }

  // Also verify Origin / Referer host matches if present
  const origin = req.headers.origin;
  if (origin) {
    try {
      const originUrl = new URL(origin);
      const allowedOrigins = getAllowedOrigins(req);
      if (!allowedOrigins.has(originUrl.origin)) {
        return res.status(403).json({ error: 'İzin verilmeyen kaynak (Origin).' });
      }
    } catch {
      return res.status(403).json({ error: 'Geçersiz Origin başlığı.' });
    }
  }

  next();
}

const DEFAULT_PRODUCTION_ORIGINS = [
  'https://www.semerkandtv.com.tr',
  'https://semerkandtv.com.tr',
  'https://www.semerkandway.com',
  'https://semerkandway.com',
];

export function getAllowedOrigins(req) {
  const allowed = new Set(DEFAULT_PRODUCTION_ORIGINS);
  if (process.env.ALLOWED_ORIGINS) {
    for (const item of process.env.ALLOWED_ORIGINS.split(',')) {
      const trimmed = item.trim();
      if (trimmed) allowed.add(trimmed);
    }
  }
  const host = req?.headers?.host;
  if (host) {
    allowed.add(`http://${host}`);
    allowed.add(`https://${host}`);
  }
  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
    allowed.add('http://localhost:3001');
    allowed.add('http://127.0.0.1:3001');
  }
  return allowed;
}

// ==========================================
// 5. SLIDING-WINDOW RATE LIMITER
// ==========================================
export function createRateLimiter({ windowMs, max, message, keyPrefix = 'rl', onLimitReached = null }) {
  const hits = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const recent = timestamps.filter((t) => now - t < windowMs);
      if (recent.length === 0) hits.delete(key);
      else hits.set(key, recent);
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  if (cleanupTimer.unref) cleanupTimer.unref();

  return (req, res, next) => {
    const ip = getClientIp(req);
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const prev = hits.get(key) || [];
    const recent = prev.filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      const retryAfterSec = Math.ceil((windowMs - (now - recent[0])) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      if (typeof onLimitReached === 'function') {
        try {
          onLimitReached(req, ip);
        } catch {
          // ignore
        }
      }
      return res.status(429).json({
        error: message || 'Çok fazla istek gönderildi. Lütfen biraz bekleyip tekrar deneyin.',
      });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function getClientIp(req) {
  // Behind Cloudflare + trusted reverse proxy, CF-Connecting-IP carries the real visitor IP
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim().slice(0, 64);
  }
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(ip).replace(/^::ffff:/, '').slice(0, 64);
}

// Parse clean human-readable device / OS / browser label from User-Agent
export function parseDeviceInfo(userAgent = '') {
  const ua = String(userAgent || '').slice(0, 300);
  if (!ua) return { label: 'Bilinmeyen Cihaz', raw: '' };

  let os = 'Bilinmeyen OS';
  if (/iPhone|iPad|iPod/i.test(ua)) os = /iPad/i.test(ua) ? 'iPad (iOS)' : 'iPhone (iOS)';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Tarayıcı';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
  else if (/curl|wget|python|node|postman|bot|scanner/i.test(ua)) {
    const m = ua.match(/(curl|wget|python[^\s]*|node[^\s]*|postman[^\s]*|bot[^\s]*|scanner[^\s]*)/i);
    browser = m ? `İstemci (${m[1]})` : 'Otomatik İstemci';
  }

  return { label: `${os} • ${browser}`, raw: ua };
}

// Cryptographically strong random password generator for newly invited admin users
export function generateStrongPassword(length = 14) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%*?-_';
  const all = upper + lower + digits + special;

  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    special[crypto.randomInt(special.length)],
  ];
  while (chars.length < length) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function isValidIpInput(ip) {
  if (typeof ip !== 'string') return false;
  const trimmed = ip.trim();
  if (!trimmed || trimmed.length > 64) return false;
  // IPv4 or IPv6 basic validation
  return /^[0-9a-fA-F:.]+$/.test(trimmed);
}

// ==========================================
// 6. PROTOTYPE POLLUTION SANITIZER
// ==========================================
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripDangerousKeys(value) {
  if (Array.isArray(value)) {
    return value.map(stripDangerousKeys);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      clean[k] = stripDangerousKeys(v);
    }
    return clean;
  }
  return value;
}

export function sanitizeBodyMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  next();
}

// ==========================================
// 7. INPUT, URL & HTML VALIDATION / SANITIZATION
// ==========================================
export function isStrongPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) return false;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  const hasSpecial = /[^A-Za-z0-9]/.test(password);
  return hasUpper && hasLower && hasDigit && hasSpecial;
}

export function isValidUsername(username) {
  return typeof username === 'string' && /^[a-zA-Z0-9._-]{3,32}$/.test(username.trim());
}

export function isValidEmail(email) {
  return (
    typeof email === 'string' &&
    email.trim().length <= 160 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())
  );
}

export function isValidPhone(phone) {
  if (!phone) return true;
  return typeof phone === 'string' && /^[+\d\s().-]{7,25}$/.test(phone.trim());
}

export function sanitizeText(val, maxLen = 500, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, maxLen);
}

export function sanitizeUrl(val, { allowRelative = true, fallback = '' } = {}) {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length > 2048) return fallback;

  // Reject dangerous schemes regardless of whitespace/casing
  const normalized = trimmed.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:')
  ) {
    return fallback;
  }

  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function sanitizeMapEmbedUrl(val, fallback = '') {
  const safe = sanitizeUrl(val, { allowRelative: false, fallback: '' });
  if (!safe) return fallback;
  try {
    const u = new URL(safe);
    if (
      u.protocol === 'https:' &&
      (u.hostname === 'www.google.com' || u.hostname === 'maps.google.com') &&
      u.pathname.startsWith('/maps/embed')
    ) {
      return safe;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function sanitizeHexColor(val, fallback = '#0F9EA8') {
  if (typeof val !== 'string') return fallback;
  return /^#[0-9a-fA-F]{3,8}$/.test(val.trim()) ? val.trim() : fallback;
}

// Strict allowlist HTML sanitizer for corporate pages (prevents Stored XSS)
const ALLOWED_HTML_TAGS = new Set([
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'blockquote',
  'hr',
  'a',
  'span',
  'div',
]);

export function sanitizeRichHtml(input = '') {
  if (typeof input !== 'string') return '';
  let html = input.slice(0, 100000);

  // Strip dangerous block tags including their inner contents
  html = html.replace(
    /<\s*(script|style|iframe|object|embed|svg|math|form|input|textarea|button|meta|link|base)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  html = html.replace(
    /<\s*(script|style|iframe|object|embed|svg|math|form|input|textarea|button|meta|link|base)\b[^>]*\/?>/gi,
    ''
  );
  // Strip HTML comments
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  // Filter every remaining tag against allowlist & strip unsafe attributes
  html = html.replace(/<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (_match, slash, rawTag, attrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) return '';
    if (slash) return `</${tag}>`;
    if (tag === 'br' || tag === 'hr') return `<${tag} />`;

    if (tag === 'a') {
      const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i);
      const rawHref = hrefMatch ? hrefMatch[1] || hrefMatch[2] || hrefMatch[3] || '' : '';
      const safeHref = sanitizeUrl(rawHref, { allowRelative: true, fallback: '' });
      if (!safeHref) return '<a>';
      const escapedHref = safeHref.replace(/"/g, '&quot;');
      const isExternal = /^https?:\/\//i.test(safeHref);
      return isExternal
        ? `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer">`
        : `<a href="${escapedHref}">`;
    }

    return `<${tag}>`;
  });

  return html;
}

// ==========================================
// 8. UPLOAD FILE MAGIC-BYTE VALIDATION
// ==========================================
export const ALLOWED_MEDIA_MIMES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
]);

export function verifyMediaMagicBytes(filePath, mimeType) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;

    switch (mimeType) {
      case 'image/jpeg':
        return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      case 'image/png':
        return (
          buf[0] === 0x89 &&
          buf[1] === 0x50 &&
          buf[2] === 0x4e &&
          buf[3] === 0x47 &&
          buf[4] === 0x0d &&
          buf[5] === 0x0a &&
          buf[6] === 0x1a &&
          buf[7] === 0x0a
        );
      case 'image/gif':
        return buf.subarray(0, 4).toString('ascii') === 'GIF8';
      case 'image/webp':
        return (
          buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buf.subarray(8, 12).toString('ascii') === 'WEBP'
        );
      case 'video/webm':
        return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      case 'video/mp4':
        return buf.subarray(4, 8).toString('ascii') === 'ftyp';
      default:
        return false;
    }
  } catch {
    return false;
  }
}

export function verifyXlsxBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  // XLSX is a ZIP archive starting with PK\x03\x04
  return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
}

// ==========================================
// 9. SECURITY AUDIT LOGGER
// ==========================================
export function logSecurityEvent(event, details = {}) {
  const entry = {
    ts: new Date().toISOString(),
    event,
    ...details,
  };
  console.log(`[SECURITY] ${JSON.stringify(entry)}`);
}
