import express from 'express';
import cors from 'cors';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initDb, getDb, saveDb, toSlug } from './db.js';
import { inspectAndParseExcel } from './excelParser.js';
import {
  flushRelayCache,
  getRelayStats,
  handleLivePlaylist,
  handleLiveSegment,
  probeChannelUpstreams,
} from './hlsRelay.js';
import {
  ALLOWED_MEDIA_MIMES,
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  createRateLimiter,
  csrfProtectionMiddleware,
  generateStrongPassword,
  getAllowedOrigins,
  getClientIp,
  getJwtSecret,
  isStrongPassword,
  isValidEmail,
  isValidIpInput,
  isValidPhone,
  isValidUsername,
  logSecurityEvent,
  parseCookies,
  parseDeviceInfo,
  sanitizeBodyMiddleware,
  sanitizeHexColor,
  sanitizeMapEmbedUrl,
  sanitizeRichHtml,
  sanitizeText,
  sanitizeUrl,
  securityHeadersMiddleware,
  setSessionCookie,
  verifyMediaMagicBytes,
  verifyXlsxBuffer,
} from './security.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const UPLOADS_DIR = path.join(ROOT_DIR, 'public', 'uploads');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const JWT_SECRET = getJwtSecret();
const JWT_ISSUER = 'semerkand-portal';
const JWT_AUDIENCE = 'semerkand-admin';
const PORT = Number(process.env.PORT) || 3001;

// Pre-computed dummy bcrypt hash used for constant-time comparison when username mismatches
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('Dummy_Compare_Never_Matches_99!', 12);

const app = express();
app.disable('x-powered-by');
if (process.env.NODE_ENV === 'production') {
  // Trust bounded proxy hops (e.g. Cloudflare -> Coolify Traefik) to prevent X-Forwarded-For spoofing
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS) || 1);
}

// Fast healthcheck endpoint for Coolify / Docker / Load Balancers (exempt from rate limits)
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    status: 'healthy',
    uptimeSec: Math.floor(process.uptime()),
  });
});

// Security headers on every response
app.use(securityHeadersMiddleware);

// Strict CORS configuration
app.use(
  cors((req, cb) => {
    const origin = req.headers.origin;
    if (!origin) {
      return cb(null, { origin: false, credentials: true });
    }
    const allowed = getAllowedOrigins(req);
    if (allowed.has(origin)) {
      return cb(null, {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'X-Requested-With'],
      });
    }
    return cb(null, { origin: false });
  })
);

// Bounded JSON body parser + prototype pollution guard + CSRF check
app.use(express.json({ limit: '1mb' }));
app.use(sanitizeBodyMiddleware);
app.use(csrfProtectionMiddleware);

// ==========================================
// REAL-TIME TRAFFIC MONITOR, LOGGING & AUTO-BLOCK FIREWALL
// ==========================================
const ipTrafficTracker = new Map(); // ip -> live stats (15m sliding window)
const authFailureWindow = new Map(); // ip -> timestamps[]
const rateLimitViolationWindow = new Map(); // ip -> timestamps[]
const blockedLogThrottle = new Map(); // ip -> lastLoggedTs

const AUTO_BLOCK_AUTH_THRESHOLD = 5;
const AUTO_BLOCK_WINDOW_MS = 15 * 60 * 1000;
const AUTO_BLOCK_DURATION_MS = 60 * 60 * 1000; // 60 min default auto-block
const MAX_SECURITY_LOGS = 500;

// Periodic cleanup for live traffic tracker
const trafficJanitor = setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of ipTrafficTracker.entries()) {
    if (now - rec.lastSeenMs > 30 * 60 * 1000) {
      ipTrafficTracker.delete(ip);
    }
  }
  for (const [ip, arr] of authFailureWindow.entries()) {
    const recent = arr.filter((t) => now - t < AUTO_BLOCK_WINDOW_MS);
    if (recent.length === 0) authFailureWindow.delete(ip);
    else authFailureWindow.set(ip, recent);
  }
  for (const [ip, arr] of rateLimitViolationWindow.entries()) {
    const recent = arr.filter((t) => now - t < 10 * 60 * 1000);
    if (recent.length === 0) rateLimitViolationWindow.delete(ip);
    else rateLimitViolationWindow.set(ip, recent);
  }
}, 5 * 60 * 1000);
if (trafficJanitor.unref) trafficJanitor.unref();

function recordSecurityLog(req, { event, severity = 'info', email = '', detail = '', ipOverride = '' }) {
  const ip = ipOverride || getClientIp(req);
  const dev = req ? parseDeviceInfo(req.headers?.['user-agent'] || '') : { label: 'Sistem', raw: '' };
  const entry = {
    id: `sec-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    ts: new Date().toISOString(),
    ip,
    device: dev.label,
    userAgent: dev.raw,
    method: req?.method || 'SYSTEM',
    path: req?.originalUrl?.split('?')[0] || '',
    event,
    severity,
    email: email || '',
    detail: detail || '',
  };
  try {
    const db = getDb();
    if (!Array.isArray(db.securityLogs)) db.securityLogs = [];
    db.securityLogs.unshift(entry);
    if (db.securityLogs.length > MAX_SECURITY_LOGS) {
      db.securityLogs = db.securityLogs.slice(0, MAX_SECURITY_LOGS);
    }
    saveDb();
  } catch {
    // DB might not be ready yet
  }
  logSecurityEvent(event, { ip, device: dev.label, email, severity, detail });
  return entry;
}

function pruneExpiredBlocks(db) {
  if (!Array.isArray(db.blockedIps)) {
    db.blockedIps = [];
    return false;
  }
  const now = Date.now();
  const before = db.blockedIps.length;
  db.blockedIps = db.blockedIps.filter(
    (b) => !b.expiresAt || new Date(b.expiresAt).getTime() > now
  );
  if (db.blockedIps.length !== before) {
    saveDb();
    return true;
  }
  return false;
}

function getActiveIpBlock(db, ip) {
  pruneExpiredBlocks(db);
  return db.blockedIps.find((b) => b.ip === ip) || null;
}

function blockIpAddress(
  db,
  req,
  { ip, reason, durationMinutes = 60, autoBlocked = true, failedCount = 0, email = '' }
) {
  if (!Array.isArray(db.blockedIps)) db.blockedIps = [];
  const now = Date.now();
  const expiresAt =
    durationMinutes && durationMinutes > 0
      ? new Date(now + durationMinutes * 60 * 1000).toISOString()
      : null;
  const dev = req ? parseDeviceInfo(req.headers?.['user-agent'] || '') : { label: 'Bilinmiyor', raw: '' };

  const existingIdx = db.blockedIps.findIndex((b) => b.ip === ip);
  const record = {
    ip,
    reason: sanitizeText(reason, 200) || 'Güvenlik politikası ihlali',
    blockedAt: new Date(now).toISOString(),
    expiresAt,
    autoBlocked: Boolean(autoBlocked),
    failedCount: Number(failedCount) || 0,
    lastDevice: dev.label,
    lastEmail: sanitizeText(email, 160),
  };

  if (existingIdx >= 0) db.blockedIps[existingIdx] = record;
  else db.blockedIps.unshift(record);
  saveDb();

  recordSecurityLog(req, {
    event: autoBlocked ? 'auto_blocked' : 'manual_block',
    severity: 'critical',
    email,
    ipOverride: ip,
    detail: `${record.reason}${expiresAt ? ` (${durationMinutes} dk)` : ' (Kalıcı)'}`,
  });

  return record;
}

function recordAuthFailure(req, email, reason) {
  const ip = getClientIp(req);
  const now = Date.now();
  const prev = (authFailureWindow.get(ip) || []).filter((t) => now - t < AUTO_BLOCK_WINDOW_MS);
  prev.push(now);
  authFailureWindow.set(ip, prev);

  const tracker = ipTrafficTracker.get(ip);
  if (tracker) tracker.failedCount += 1;

  recordSecurityLog(req, {
    event: reason.includes('e-posta') ? 'email_denied' : 'login_failed',
    severity: prev.length >= 3 ? 'warn' : 'info',
    email,
    detail: `${reason} (Deneme ${prev.length}/${AUTO_BLOCK_AUTH_THRESHOLD})`,
  });

  if (prev.length >= AUTO_BLOCK_AUTH_THRESHOLD) {
    const db = getDb();
    blockIpAddress(db, req, {
      ip,
      reason: `${AUTO_BLOCK_AUTH_THRESHOLD} başarısız giriş/e-posta denemesi — otomatik engellendi`,
      durationMinutes: Math.round(AUTO_BLOCK_DURATION_MS / 60000),
      autoBlocked: true,
      failedCount: prev.length,
      email,
    });
    return { blocked: true, count: prev.length };
  }
  return { blocked: false, count: prev.length };
}

function handleRateLimitViolation(req, ip) {
  const now = Date.now();
  const prev = (rateLimitViolationWindow.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  prev.push(now);
  rateLimitViolationWindow.set(ip, prev);

  const tracker = ipTrafficTracker.get(ip);
  if (tracker) tracker.failedCount += 1;

  recordSecurityLog(req, {
    event: 'rate_limited',
    severity: 'warn',
    detail: `Hız sınırı aşıldı (${prev.length}/3)`,
  });

  if (prev.length >= 3) {
    const db = getDb();
    blockIpAddress(db, req, {
      ip,
      reason: 'Aşırı istek / flood tespiti — otomatik engellendi',
      durationMinutes: 60,
      autoBlocked: true,
      failedCount: prev.length,
    });
  }
}

function ipBlockEnforcementMiddleware(req, res, next) {
  if (req.path === '/api/health') return next();
  const ip = getClientIp(req);
  const db = getDb();
  const block = getActiveIpBlock(db, ip);
  if (block) {
    const lastLog = blockedLogThrottle.get(ip) || 0;
    if (Date.now() - lastLog > 60 * 1000) {
      blockedLogThrottle.set(ip, Date.now());
      recordSecurityLog(req, {
        event: 'blocked_request',
        severity: 'warn',
        detail: `Engelli IP erişimi reddedildi (${block.reason})`,
      });
    }
    const msg = block.expiresAt
      ? 'IP adresiniz güvenlik politikası nedeniyle geçici olarak engellenmiştir.'
      : 'IP adresiniz yönetici tarafından kalıcı olarak engellenmiştir.';
    if (req.path.startsWith('/api/')) {
      return res.status(403).json({ error: msg });
    }
    return res
      .status(403)
      .type('text/html; charset=utf-8')
      .send(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>403 Erişim Engellendi</title></head><body style="font-family:sans-serif;background:#06131C;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0"><div style="max-width:440px;padding:32px;border:1px solid rgba(255,255,255,.15);border-radius:16px;background:rgba(15,23,42,.85);text-align:center"><h1 style="margin:0 0 10px;font-size:20px;color:#fb7185">403 — Erişim Engellendi</h1><p style="margin:0;font-size:14px;color:#cbd5e1">${msg}</p></div></body></html>`);
  }
  next();
}

// Track live API requests per IP + Device + detailed endpoint history (excluding high-frequency video segments)
app.use('/api/', (req, res, next) => {
  if (!req.path.startsWith('/live/seg/') && req.path !== '/health') {
    const ip = getClientIp(req);
    const dev = parseDeviceInfo(req.headers['user-agent'] || '');
    const now = Date.now();
    const fullPath = `${req.method} /api${req.path}`;
    const qIdx = req.originalUrl.indexOf('?');
    const queryStr = qIdx >= 0 ? req.originalUrl.slice(qIdx).slice(0, 180) : '';
    const referer = String(req.headers['referer'] || '').slice(0, 200);
    const country = String(req.headers['cf-ipcountry'] || '').trim().toUpperCase().slice(0, 8);
    const acceptLanguage = String(req.headers['accept-language'] || '').slice(0, 80);

    const reqEntry = {
      ts: new Date(now).toISOString(),
      method: req.method,
      path: `/api${req.path}`,
      query: queryStr,
      status: 0,
      referer,
    };

    let rec = ipTrafficTracker.get(ip);
    if (rec) {
      rec.requestCount += 1;
      rec.lastSeenMs = now;
      rec.lastSeenAt = reqEntry.ts;
      rec.lastPath = fullPath;
      rec.device = dev.label;
      rec.userAgent = dev.raw;
      if (country) rec.country = country;
      if (acceptLanguage) rec.acceptLanguage = acceptLanguage;
      if (referer) rec.referer = referer;
      rec.pathCounts.set(fullPath, (rec.pathCounts.get(fullPath) || 0) + 1);
      rec.recentRequests.unshift(reqEntry);
      if (rec.recentRequests.length > 25) rec.recentRequests.length = 25;
    } else {
      const pathCounts = new Map([[fullPath, 1]]);
      rec = {
        ip,
        device: dev.label,
        userAgent: dev.raw,
        country,
        acceptLanguage,
        referer,
        requestCount: 1,
        failedCount: 0,
        firstSeenAt: reqEntry.ts,
        lastSeenAt: reqEntry.ts,
        lastSeenMs: now,
        lastPath: fullPath,
        pathCounts,
        recentRequests: [reqEntry],
      };
      ipTrafficTracker.set(ip, rec);
    }

    res.on('finish', () => {
      reqEntry.status = res.statusCode;
      if (res.statusCode === 401 || res.statusCode === 403 || res.statusCode === 429) {
        // Count non-auth middleware rejections too (avoid double-counting already counted auth failures)
        if (!req.path.startsWith('/auth/')) {
          rec.failedCount += 1;
        }
      }
    });
  }
  next();
});

// Enforce IP blocks globally across ALL API routes and public pages (except /api/health)
app.use(ipBlockEnforcementMiddleware);

// General API rate limiter (excludes high-frequency HLS live segment routes)
const generalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  keyPrefix: 'api',
  onLimitReached: handleRateLimitViolation,
});
const liveStreamLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 2400,
  keyPrefix: 'live',
});
app.use('/api/', (req, res, next) => {
  if (req.path.startsWith('/live/')) return liveStreamLimiter(req, res, next);
  return generalApiLimiter(req, res, next);
});

// Hardened static serving for /uploads (no script execution, no directory listing)
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; img-src 'self'; media-src 'self'; sandbox"
    );
    next();
  },
  express.static(UPLOADS_DIR, { dotfiles: 'deny', index: false })
);

// ==========================================
// HARDENED FILE UPLOAD CONFIG
// ==========================================
const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const safeExt = ALLOWED_MEDIA_MIMES.get(file.mimetype);
    if (!safeExt) {
      return cb(new Error('Desteklenmeyen dosya türü.'));
    }
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MEDIA_MIMES.has(file.mimetype)) {
      return cb(
        new Error('Yalnızca JPG, PNG, WEBP, GIF, MP4 ve WEBM dosyaları yüklenebilir.')
      );
    }
    cb(null, true);
  },
});

const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.xlsx') {
      return cb(new Error('Yalnızca .xlsx uzantılı Excel dosyaları kabul edilir.'));
    }
    cb(null, true);
  },
});

// ==========================================
// RATE LIMITERS & AUTH PROTECTION
// ==========================================
const emailCheckLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  keyPrefix: 'email-check',
  message: 'Çok fazla e-posta doğrulama denemesi. Lütfen 15 dakika sonra tekrar deneyin.',
  onLimitReached: handleRateLimitViolation,
});

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'login',
  message: 'Çok fazla giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.',
  onLimitReached: handleRateLimitViolation,
});

const contactLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyPrefix: 'contact',
  message: 'Kısa sürede çok fazla mesaj gönderdiniz. Lütfen daha sonra tekrar deneyin.',
  onLimitReached: handleRateLimitViolation,
});

const viewLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 60,
  keyPrefix: 'view',
});

// ==========================================
// MULTI-ADMIN AUTH HELPERS (EMAIL-FIRST)
// ==========================================
function findUserByEmail(db, rawEmail) {
  if (!Array.isArray(db.users) || !rawEmail) return null;
  const target = String(rawEmail).trim().toLowerCase();
  return db.users.find((u) => String(u.email || '').trim().toLowerCase() === target) || null;
}

function findUserById(db, id) {
  if (!Array.isArray(db.users) || !id) return null;
  return db.users.find((u) => u.id === id) || null;
}

function safeAdminUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username || user.email,
    displayName: user.displayName || 'Yayın Yöneticisi',
    email: user.email || '',
    phone: user.phone || '',
    role: user.role === 'superadmin' ? 'superadmin' : 'admin',
    active: user.active !== false,
    mustChangePassword: Boolean(user.mustChangePassword),
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
    lastLoginAt: user.lastLoginAt || null,
    lastLoginIp: user.lastLoginIp || null,
    lastLoginDevice: user.lastLoginDevice || null,
  };
}

function signAdminToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 1,
      role: user.role === 'superadmin' ? 'superadmin' : 'admin',
    },
    JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: '8h',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    }
  );
}

function requireAdmin(req, res, next) {
  const ip = getClientIp(req);
  const db = getDb();
  const block = getActiveIpBlock(db, ip);
  if (block) {
    clearSessionCookie(req, res);
    return res.status(403).json({ error: 'IP adresiniz engellenmiştir.' });
  }

  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ error: 'Yetkilendirme gerekli.' });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    const admin = findUserById(db, payload.sub);
    if (
      !admin ||
      admin.active === false ||
      payload.tv !== (admin.tokenVersion ?? 1)
    ) {
      clearSessionCookie(req, res);
      return res.status(401).json({ error: 'Oturum süresi doldu veya geçersiz.' });
    }
    req.adminRecord = admin;
    req.adminUser = safeAdminUser(admin);

    // Enforce forced initial password change before allowing panel API access
    const allowedWhileForced =
      req.path === '/api/auth/me' ||
      req.path === '/api/auth/change-password' ||
      req.path === '/api/auth/logout';
    if (admin.mustChangePassword && !allowedWhileForced) {
      return res.status(403).json({
        error: 'Devam etmek için önce kendi yeni şifrenizi belirlemelisiniz.',
        mustChangePassword: true,
      });
    }

    next();
  } catch {
    clearSessionCookie(req, res);
    return res.status(401).json({ error: 'Oturum süresi doldu veya geçersiz.' });
  }
}

function validChannel(channelId) {
  return channelId === 'hd' || channelId === 'way';
}

function isHlsStreamUrl(url = '') {
  return /\.m3u8(\?.*)?$/i.test(String(url).trim());
}

// Mask raw Kiloview E3 upstream IPs from public APIs; respect active liveSourceType (youtube vs cdn)
function toPublicChannel(channel) {
  if (!channel) return channel;
  const sourceType = channel.liveSourceType === 'youtube' ? 'youtube' : 'cdn';

  if (sourceType === 'youtube') {
    return {
      ...channel,
      liveSourceType: 'youtube',
      liveStreamUrl: (channel.liveYoutubeUrl || '').trim(),
      liveBackupUrl: '',
    };
  }

  const shouldRelay =
    channel.useRelay !== false &&
    (isHlsStreamUrl(channel.liveStreamUrl) || isHlsStreamUrl(channel.liveBackupUrl));
  if (!shouldRelay) {
    return {
      ...channel,
      liveSourceType: 'cdn',
    };
  }
  return {
    ...channel,
    liveSourceType: 'cdn',
    liveStreamUrl: `/api/live/${channel.id}/playlist.m3u8`,
    liveBackupUrl: '',
  };
}

// ==========================================
// AUTH & ADMIN ACCOUNT ENDPOINTS (EMAIL-FIRST 2-STEP)
// ==========================================
app.post('/api/auth/check-email', ipBlockEnforcementMiddleware, emailCheckLimiter, (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!rawEmail || !isValidEmail(rawEmail)) {
    return res.status(400).json({ allowed: false, error: 'Geçerli bir e-posta adresi girin.' });
  }

  const db = getDb();
  const user = findUserByEmail(db, rawEmail);
  if (!user || user.active === false) {
    const fail = recordAuthFailure(req, rawEmail, 'Yetkisiz e-posta denemesi');
    return res.status(fail.blocked ? 403 : 403).json({
      allowed: false,
      error: fail.blocked
        ? 'Çok fazla yetkisiz deneme nedeniyle IP adresiniz otomatik olarak engellendi.'
        : 'Bu e-posta adresi yönetim paneli erişimi için yetkili değil.',
    });
  }

  res.json({
    allowed: true,
    email: user.email,
    displayName: user.displayName || user.email,
    mustChangePassword: Boolean(user.mustChangePassword),
  });
});

app.post('/api/auth/login', ipBlockEnforcementMiddleware, loginLimiter, (req, res) => {
  const ip = getClientIp(req);
  const rawEmail =
    typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : typeof req.body?.username === 'string'
        ? req.body.username.trim().toLowerCase()
        : '';
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!rawEmail || !rawPassword || rawEmail.length > 160 || rawPassword.length > 128) {
    return res.status(400).json({ error: 'E-posta ve şifre zorunludur.' });
  }

  const db = getDb();
  const user = findUserByEmail(db, rawEmail);

  // Constant-time-style password check even when email does not match
  const isValidAccount = Boolean(user && user.active !== false);
  const hashToCheck = isValidAccount ? user.passwordHash : DUMMY_BCRYPT_HASH;
  const passwordMatches = bcrypt.compareSync(rawPassword, hashToCheck);

  if (!isValidAccount || !passwordMatches) {
    const fail = recordAuthFailure(req, rawEmail, 'Hatalı şifre veya yetkisiz giriş denemesi');
    return res.status(fail.blocked ? 403 : 401).json({
      error: fail.blocked
        ? 'Çok fazla hatalı giriş denemesi nedeniyle IP adresiniz otomatik olarak engellendi.'
        : 'E-posta veya şifre hatalı.',
    });
  }

  authFailureWindow.delete(ip);
  const dev = parseDeviceInfo(req.headers['user-agent'] || '');
  user.lastLoginAt = new Date().toISOString();
  user.lastLoginIp = ip;
  user.lastLoginDevice = dev.label;
  saveDb();

  const token = signAdminToken(user);
  setSessionCookie(req, res, token);
  recordSecurityLog(req, {
    event: 'login_success',
    severity: 'info',
    email: user.email,
    detail: user.mustChangePassword
      ? 'İlk giriş başarılı (şifre belirleme bekleniyor)'
      : 'Yönetim paneli girişi başarılı',
  });

  res.json({
    ok: true,
    user: safeAdminUser(user),
  });
});

app.post('/api/auth/logout', (req, res) => {
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[SESSION_COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      const db = getDb();
      const user = findUserById(db, payload.sub);
      if (user) {
        user.tokenVersion = (user.tokenVersion ?? 1) + 1;
        saveDb();
        recordSecurityLog(req, {
          event: 'logout',
          severity: 'info',
          email: user.email,
          detail: 'Yönetici oturumu kapatıldı',
        });
      }
    } catch {
      // Ignore expired/invalid token on logout
    }
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAdmin, (req, res) => {
  res.json({ user: req.adminUser });
});

app.put('/api/auth/profile', requireAdmin, (req, res) => {
  const { username, displayName, email, phone, currentPassword } = req.body || {};

  if (typeof currentPassword !== 'string' || !currentPassword) {
    return res.status(400).json({ error: 'Değişiklikleri kaydetmek için mevcut şifrenizi girin.' });
  }

  const admin = req.adminRecord;
  if (!bcrypt.compareSync(currentPassword, admin.passwordHash)) {
    recordSecurityLog(req, {
      event: 'profile_update_denied',
      severity: 'warn',
      email: admin.email,
      detail: 'Profil güncellemesinde hatalı mevcut şifre',
    });
    return res.status(400).json({ error: 'Mevcut şifre doğrulanamadı.' });
  }

  const nextUsername = typeof username === 'string' ? username.trim() : admin.username;
  const nextDisplayName =
    typeof displayName === 'string' ? sanitizeText(displayName, 80, admin.displayName) : admin.displayName;
  const nextEmail = typeof email === 'string' ? email.trim().toLowerCase() : admin.email;
  const nextPhone = typeof phone === 'string' ? phone.trim() : admin.phone;

  if (nextUsername && !isValidUsername(nextUsername)) {
    return res.status(400).json({
      error: 'Kullanıcı adı 3-32 karakter olmalı ve yalnızca harf, rakam, ".", "_" veya "-" içermelidir.',
    });
  }
  if (!nextDisplayName || nextDisplayName.length < 2) {
    return res.status(400).json({ error: 'Görünen ad en az 2 karakter olmalıdır.' });
  }
  if (!isValidEmail(nextEmail)) {
    return res.status(400).json({ error: 'Geçerli bir e-posta adresi girin.' });
  }
  if (!isValidPhone(nextPhone)) {
    return res.status(400).json({ error: 'Geçerli bir telefon numarası girin.' });
  }

  const db = getDb();
  const duplicate = db.users.find(
    (u) => u.id !== admin.id && String(u.email || '').toLowerCase() === nextEmail
  );
  if (duplicate) {
    return res.status(409).json({ error: 'Bu e-posta adresi başka bir yönetici tarafından kullanılıyor.' });
  }

  const identityChanged = nextEmail !== admin.email || nextUsername !== admin.username;
  admin.username = nextUsername || admin.username;
  admin.displayName = nextDisplayName;
  admin.email = nextEmail;
  admin.phone = nextPhone;
  admin.updatedAt = new Date().toISOString();

  if (identityChanged) {
    admin.tokenVersion = (admin.tokenVersion ?? 1) + 1;
  }

  saveDb();

  if (identityChanged) {
    const freshToken = signAdminToken(admin);
    setSessionCookie(req, res, freshToken);
  }

  recordSecurityLog(req, {
    event: 'profile_updated',
    severity: 'info',
    email: admin.email,
    detail: 'Yönetici profil bilgileri güncellendi',
  });

  res.json({
    ok: true,
    user: safeAdminUser(admin),
    message: 'Yönetici bilgileri başarıyla güncellendi.',
  });
});

app.post('/api/auth/change-password', requireAdmin, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};

  if (typeof currentPassword !== 'string' || !currentPassword) {
    return res.status(400).json({ error: 'Mevcut şifrenizi girin.' });
  }
  if (!isStrongPassword(newPassword)) {
    return res.status(400).json({
      error:
        'Yeni şifre en az 8 karakter olmalı; en az 1 büyük harf, 1 küçük harf, 1 rakam ve 1 özel karakter içermelidir.',
    });
  }
  if (newPassword === currentPassword) {
    return res.status(400).json({ error: 'Yeni şifre mevcut şifreden farklı olmalıdır.' });
  }

  const admin = req.adminRecord;
  if (!bcrypt.compareSync(currentPassword, admin.passwordHash)) {
    recordSecurityLog(req, {
      event: 'password_change_denied',
      severity: 'warn',
      email: admin.email,
      detail: 'Şifre değişikliğinde hatalı mevcut şifre',
    });
    return res.status(400).json({ error: 'Mevcut şifre doğrulanamadı.' });
  }

  const wasFirstLogin = Boolean(admin.mustChangePassword);
  admin.passwordHash = bcrypt.hashSync(newPassword, 12);
  admin.mustChangePassword = false;
  admin.tokenVersion = (admin.tokenVersion ?? 1) + 1;
  admin.updatedAt = new Date().toISOString();
  saveDb();

  // Issue fresh cookie for current session while invalidating all prior sessions
  const freshToken = signAdminToken(admin);
  setSessionCookie(req, res, freshToken);
  recordSecurityLog(req, {
    event: 'password_changed',
    severity: 'info',
    email: admin.email,
    detail: wasFirstLogin ? 'İlk giriş şifresi kullanıcı tarafından belirlendi' : 'Yönetici şifresi değiştirildi',
  });

  res.json({
    ok: true,
    user: safeAdminUser(admin),
    message: wasFirstLogin
      ? 'Şifreniz belirlendi! Yönetim paneline hoş geldiniz.'
      : 'Şifreniz başarıyla güncellendi ve önceki oturumlar sonlandırıldı.',
  });
});

// ==========================================
// ADMIN USERS MANAGEMENT API (AUTHORIZED EMAILS)
// ==========================================
app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({
    users: (db.users || []).map(safeAdminUser),
  });
});

app.post('/api/admin/users', requireAdmin, (req, res) => {
  const b = req.body || {};
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const displayName = sanitizeText(b.displayName, 80);
  const phone = sanitizeText(b.phone, 25);
  const role = b.role === 'superadmin' ? 'superadmin' : 'admin';

  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Geçerli bir e-posta adresi girin.' });
  }
  if (!displayName || displayName.length < 2) {
    return res.status(400).json({ error: 'Ad Soyad en az 2 karakter olmalıdır.' });
  }
  if (phone && !isValidPhone(phone)) {
    return res.status(400).json({ error: 'Geçerli bir telefon numarası girin.' });
  }

  const db = getDb();
  if (findUserByEmail(db, email)) {
    return res.status(409).json({ error: 'Bu e-posta adresi zaten yetkili kullanıcı listesinde.' });
  }

  const temporaryPassword = generateStrongPassword(14);
  const now = new Date().toISOString();
  const newUser = {
    id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    username: toSlug(email.split('@')[0]) || `user-${Date.now()}`,
    displayName,
    email,
    phone,
    role,
    active: true,
    mustChangePassword: true,
    passwordHash: bcrypt.hashSync(temporaryPassword, 12),
    tokenVersion: 1,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
    lastLoginIp: null,
    lastLoginDevice: null,
  };

  db.users.push(newUser);
  saveDb();

  recordSecurityLog(req, {
    event: 'user_created',
    severity: 'info',
    email: newUser.email,
    detail: `Yeni yetkili kullanıcı eklendi (${req.adminUser.email} tarafından)`,
  });

  res.status(201).json({
    ok: true,
    user: safeAdminUser(newUser),
    temporaryPassword,
    message: 'Kullanıcı oluşturuldu. Geçici şifre yalnızca bu ekranda bir kez gösterilir.',
  });
});

app.put('/api/admin/users/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const target = findUserById(db, req.params.id);
  if (!target) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });

  const b = req.body || {};
  const nextEmail = typeof b.email === 'string' ? b.email.trim().toLowerCase() : target.email;
  const nextDisplayName =
    typeof b.displayName === 'string' ? sanitizeText(b.displayName, 80, target.displayName) : target.displayName;
  const nextPhone = typeof b.phone === 'string' ? sanitizeText(b.phone, 25) : target.phone;
  const nextRole = b.role === 'superadmin' || b.role === 'admin' ? b.role : target.role;
  const nextActive = b.active !== undefined ? Boolean(b.active) : target.active !== false;

  if (!isValidEmail(nextEmail)) {
    return res.status(400).json({ error: 'Geçerli bir e-posta adresi girin.' });
  }
  if (nextPhone && !isValidPhone(nextPhone)) {
    return res.status(400).json({ error: 'Geçerli bir telefon numarası girin.' });
  }
  const dup = db.users.find(
    (u) => u.id !== target.id && String(u.email || '').toLowerCase() === nextEmail
  );
  if (dup) {
    return res.status(409).json({ error: 'Bu e-posta başka bir kullanıcıda kayıtlı.' });
  }

  // Prevent locking yourself out or leaving zero active superadmins
  if (target.id === req.adminRecord.id && !nextActive) {
    return res.status(400).json({ error: 'Kendi aktif yönetici hesabınızı pasifleştiremezsiniz.' });
  }
  const remainingSuperadmins = db.users.filter(
    (u) =>
      u.id !== target.id &&
      u.active !== false &&
      u.role === 'superadmin'
  ).length;
  if (target.role === 'superadmin' && (!nextActive || nextRole !== 'superadmin') && remainingSuperadmins === 0) {
    return res.status(400).json({ error: 'Sistemde en az bir aktif Süper Yönetici bulunmalıdır.' });
  }

  const revokeSessions = !nextActive || nextEmail !== target.email;
  target.email = nextEmail;
  target.displayName = nextDisplayName;
  target.phone = nextPhone;
  target.role = nextRole;
  target.active = nextActive;
  target.updatedAt = new Date().toISOString();
  if (revokeSessions) {
    target.tokenVersion = (target.tokenVersion ?? 1) + 1;
  }
  saveDb();

  recordSecurityLog(req, {
    event: 'user_updated',
    severity: 'info',
    email: target.email,
    detail: `Kullanıcı güncellendi (Aktif: ${nextActive ? 'Evet' : 'Hayır'}, Rol: ${nextRole})`,
  });

  res.json({ ok: true, user: safeAdminUser(target) });
});

app.post('/api/admin/users/:id/reset-password', requireAdmin, (req, res) => {
  const db = getDb();
  const target = findUserById(db, req.params.id);
  if (!target) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
  if (target.id === req.adminRecord.id) {
    return res.status(400).json({ error: 'Kendi şifrenizi Hesap & Güvenlik sekmesinden değiştirin.' });
  }

  const temporaryPassword = generateStrongPassword(14);
  target.passwordHash = bcrypt.hashSync(temporaryPassword, 12);
  target.mustChangePassword = true;
  target.tokenVersion = (target.tokenVersion ?? 1) + 1;
  target.updatedAt = new Date().toISOString();
  saveDb();

  recordSecurityLog(req, {
    event: 'user_password_reset',
    severity: 'warn',
    email: target.email,
    detail: `Geçici rastgele şifre üretildi (${req.adminUser.email} tarafından)`,
  });

  res.json({
    ok: true,
    user: safeAdminUser(target),
    temporaryPassword,
    message: 'Yeni geçici şifre oluşturuldu. Kullanıcı ilk girişte şifresini değiştirecektir.',
  });
});

app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const target = findUserById(db, req.params.id);
  if (!target) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
  if (target.id === req.adminRecord.id) {
    return res.status(400).json({ error: 'Kendi oturumunuzdaki hesabı silemezsiniz.' });
  }
  const remainingSuperadmins = db.users.filter(
    (u) => u.id !== target.id && u.active !== false && u.role === 'superadmin'
  ).length;
  if (target.role === 'superadmin' && remainingSuperadmins === 0) {
    return res.status(400).json({ error: 'Son aktif Süper Yönetici silinemez.' });
  }

  db.users = db.users.filter((u) => u.id !== target.id);
  saveDb();

  recordSecurityLog(req, {
    event: 'user_deleted',
    severity: 'warn',
    email: target.email,
    detail: `Kullanıcı silindi (${req.adminUser.email} tarafından)`,
  });

  res.json({ ok: true });
});

// ==========================================
// ADMIN SECURITY MONITOR & IP FIREWALL API
// ==========================================
function classifyClientBehavior(c, isYou, isBlocked) {
  const topPaths = Array.from(c.pathCounts?.entries() || [])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([pathStr, count]) => ({ path: pathStr, count }));

  const hitAdmin = topPaths.some((p) => p.path.includes('/api/admin/'));
  const hitAuth = topPaths.some((p) => p.path.includes('/api/auth/'));
  const isBotUa = /headless|bot|crawler|spider|curl|wget|python|node|uptime|monitor|check|lighthouse|playwright|puppeteer/i.test(
    c.userAgent || ''
  );
  const topHit = topPaths[0];
  const repeatedSinglePath = topHit && topHit.count >= 25;

  if (isBlocked) {
    return {
      behaviorLevel: 'suspicious',
      behaviorLabel: 'Engelli IP',
      behaviorDetail: 'Bu IP adresinin tüm site ve API erişimleri engellenmiştir.',
      topPaths,
    };
  }
  if (c.failedCount >= 2 || (hitAuth && c.failedCount > 0)) {
    return {
      behaviorLevel: 'suspicious',
      behaviorLabel: 'Şüpheli / Hatalı Erişim',
      behaviorDetail: `${c.failedCount} başarısız/reddedilen istek tespit edildi (${topHit ? topHit.path : c.lastPath}).`,
      topPaths,
    };
  }
  if (isYou || (hitAdmin && c.failedCount === 0)) {
    return {
      behaviorLevel: 'admin',
      behaviorLabel: 'Yönetici Oturumu',
      behaviorDetail: 'Yetkili yönetim paneli işlemleri gerçekleştiriyor.',
      topPaths,
    };
  }
  if (isBotUa || repeatedSinglePath || c.requestCount >= 40) {
    const hint = isBotUa
      ? 'Otomatik istemci / izleme botu User-Agent imzası taşıyor'
      : repeatedSinglePath
        ? `Aynı uca yüksek tekrarlı istek (${topHit.path} • ${topHit.count} kez) — izleme aracı veya tarama botu olabilir`
        : `Kısa sürede yüksek hacimli istek (${c.requestCount} istek)`;
    return {
      behaviorLevel: 'bot',
      behaviorLabel: 'Otomatik Bot / İzleme',
      behaviorDetail: hint,
      topPaths,
    };
  }
  return {
    behaviorLevel: 'normal',
    behaviorLabel: 'Normal Ziyaretçi',
    behaviorDetail: 'Standart portal ve kanal gezintisi yapıyor.',
    topPaths,
  };
}

app.get('/api/admin/security/overview', requireAdmin, (req, res) => {
  const db = getDb();
  pruneExpiredBlocks(db);
  const yourIp = getClientIp(req);
  const blockedSet = new Set((db.blockedIps || []).map((b) => b.ip));

  const now = Date.now();
  const liveClients = Array.from(ipTrafficTracker.values())
    .sort((a, b) => b.lastSeenMs - a.lastSeenMs)
    .slice(0, 100)
    .map((c) => {
      const isBlocked = blockedSet.has(c.ip);
      const isYou = c.ip === yourIp;
      const analysis = classifyClientBehavior(c, isYou, isBlocked);
      return {
        ip: c.ip,
        device: c.device,
        userAgent: c.userAgent,
        country: c.country || '',
        acceptLanguage: c.acceptLanguage || '',
        referer: c.referer || '',
        requestCount: c.requestCount,
        failedCount: c.failedCount,
        firstSeenAt: c.firstSeenAt,
        lastSeenAt: c.lastSeenAt,
        lastPath: c.lastPath,
        isBlocked,
        isYou,
        behaviorLevel: analysis.behaviorLevel,
        behaviorLabel: analysis.behaviorLabel,
        behaviorDetail: analysis.behaviorDetail,
        topPaths: analysis.topPaths,
        recentRequests: c.recentRequests || [],
      };
    });

  const logs = (db.securityLogs || []).slice(0, 150);
  const dayAgo = now - 24 * 60 * 60 * 1000;
  const failedAuth24h = (db.securityLogs || []).filter(
    (l) =>
      (l.event === 'login_failed' || l.event === 'email_denied' || l.event === 'auto_blocked') &&
      new Date(l.ts).getTime() >= dayAgo
  ).length;

  const totalRequests15m = liveClients.reduce((sum, c) => sum + c.requestCount, 0);

  res.json({
    yourIp,
    stats: {
      totalRequests15m,
      activeIps15m: liveClients.length,
      failedAuth24h,
      activeBlocks: (db.blockedIps || []).length,
      totalLogs: (db.securityLogs || []).length,
    },
    liveClients,
    blockedIps: db.blockedIps || [],
    logs,
  });
});

app.post('/api/admin/security/blocks', requireAdmin, (req, res) => {
  const b = req.body || {};
  const ip = typeof b.ip === 'string' ? b.ip.trim().replace(/^::ffff:/, '') : '';
  const reason = sanitizeText(b.reason, 200) || 'Yönetici tarafından manuel engellendi';
  const durationMinutes =
    b.durationMinutes === null || b.durationMinutes === 0 || b.durationMinutes === 'permanent'
      ? 0
      : Math.max(1, Math.min(60 * 24 * 365, Number(b.durationMinutes) || 60));

  if (!isValidIpInput(ip)) {
    return res.status(400).json({ error: 'Geçerli bir IP adresi girin (ör. 185.x.x.x).' });
  }
  const yourIp = getClientIp(req);
  if (ip === yourIp) {
    return res.status(400).json({ error: 'Kendi aktif IP adresinizi engelleyemezsiniz.' });
  }

  const db = getDb();
  const block = blockIpAddress(db, req, {
    ip,
    reason,
    durationMinutes,
    autoBlocked: false,
    failedCount: 0,
    email: req.adminUser.email,
  });

  res.status(201).json({ ok: true, block, message: `${ip} adresi engellendi.` });
});

app.delete('/api/admin/security/blocks/:ip', requireAdmin, (req, res) => {
  const ip = decodeURIComponent(req.params.ip || '').trim().replace(/^::ffff:/, '');
  const db = getDb();
  const before = (db.blockedIps || []).length;
  db.blockedIps = (db.blockedIps || []).filter((b) => b.ip !== ip);
  authFailureWindow.delete(ip);
  rateLimitViolationWindow.delete(ip);
  saveDb();

  if (db.blockedIps.length !== before) {
    recordSecurityLog(req, {
      event: 'unblocked',
      severity: 'info',
      email: req.adminUser.email,
      ipOverride: ip,
      detail: `IP engeli kaldırıldı (${req.adminUser.email} tarafından)`,
    });
  }

  res.json({ ok: true, message: `${ip} adresinin engeli kaldırıldı.` });
});

app.delete('/api/admin/security/logs', requireAdmin, (req, res) => {
  const db = getDb();
  db.securityLogs = [];
  saveDb();
  recordSecurityLog(req, {
    event: 'logs_cleared',
    severity: 'info',
    email: req.adminUser.email,
    detail: 'Güvenlik logları yönetici tarafından temizlendi',
  });
  res.json({ ok: true });
});

// ==========================================
// SELF-HOSTED HLS CDN / ORIGIN-SHIELD ROUTES
// ==========================================
app.get('/api/live/:channelId/playlist.m3u8', async (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Kanal bulunamadı.' });
  const db = getDb();
  await handleLivePlaylist(req, res, channelId, db.channels[channelId]);
});

app.get('/api/live/:channelId/seg/*', async (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Kanal bulunamadı.' });
  const db = getDb();
  const relPath = req.params[0] || '';
  const queryIdx = req.originalUrl.indexOf('?');
  const relWithQuery = queryIdx >= 0 ? `${relPath}${req.originalUrl.slice(queryIdx)}` : relPath;
  await handleLiveSegment(req, res, channelId, db.channels[channelId], relWithQuery);
});

// ==========================================
// PUBLIC PORTAL ENDPOINTS
// ==========================================
app.get('/api/portal', (_req, res) => {
  const db = getDb();
  const safePortalLanding = {
    ...db.portalLanding,
    showAdminButton: false,
  };
  res.json({
    portalLanding: safePortalLanding,
    channels: {
      hd: {
        ...toPublicChannel(db.channels.hd),
        programCount: db.programs.filter((p) => p.channelId === 'hd' && p.active).length,
        episodeCount: db.episodes.filter((e) => e.channelId === 'hd').length,
      },
      way: {
        ...toPublicChannel(db.channels.way),
        programCount: db.programs.filter((p) => p.channelId === 'way' && p.active).length,
        episodeCount: db.episodes.filter((e) => e.channelId === 'way').length,
      },
    },
  });
});

function sanitizePortalSide(bodySide, currentSide) {
  if (!bodySide || typeof bodySide !== 'object') return currentSide;
  const tags = Array.isArray(bodySide.tags)
    ? bodySide.tags
        .filter((t) => typeof t === 'string' && t.trim())
        .map((t) => sanitizeText(t, 60))
        .slice(0, 12)
    : currentSide.tags;

  return {
    topBadge: bodySide.topBadge !== undefined ? sanitizeText(bodySide.topBadge, 80) : currentSide.topBadge,
    eyebrow: bodySide.eyebrow !== undefined ? sanitizeText(bodySide.eyebrow, 80) : currentSide.eyebrow,
    titleMain: bodySide.titleMain !== undefined ? sanitizeText(bodySide.titleMain, 60) : currentSide.titleMain,
    titleAccent: bodySide.titleAccent !== undefined ? sanitizeText(bodySide.titleAccent, 40) : currentSide.titleAccent,
    tagline: bodySide.tagline !== undefined ? sanitizeText(bodySide.tagline, 160) : currentSide.tagline,
    description: bodySide.description !== undefined ? sanitizeText(bodySide.description, 400) : currentSide.description,
    enterButtonText:
      bodySide.enterButtonText !== undefined
        ? sanitizeText(bodySide.enterButtonText, 60)
        : currentSide.enterButtonText,
    liveButtonText:
      bodySide.liveButtonText !== undefined
        ? sanitizeText(bodySide.liveButtonText, 60)
        : currentSide.liveButtonText,
    tags,
    logoUrl:
      bodySide.logoUrl !== undefined
        ? sanitizeUrl(bodySide.logoUrl, { fallback: currentSide.logoUrl })
        : currentSide.logoUrl,
    watermarkLogoUrl:
      bodySide.watermarkLogoUrl !== undefined
        ? sanitizeUrl(bodySide.watermarkLogoUrl, { fallback: currentSide.watermarkLogoUrl })
        : currentSide.watermarkLogoUrl,
    watermarkOpacity:
      bodySide.watermarkOpacity !== undefined
        ? Math.max(0, Math.min(100, Number(bodySide.watermarkOpacity) || 0))
        : currentSide.watermarkOpacity,
    backgroundImageUrl:
      bodySide.backgroundImageUrl !== undefined
        ? sanitizeUrl(bodySide.backgroundImageUrl, { fallback: '' })
        : currentSide.backgroundImageUrl,
    backgroundOverlayOpacity:
      bodySide.backgroundOverlayOpacity !== undefined
        ? Math.max(0, Math.min(100, Number(bodySide.backgroundOverlayOpacity) || 0))
        : currentSide.backgroundOverlayOpacity,
    gradientFrom:
      bodySide.gradientFrom !== undefined
        ? sanitizeHexColor(bodySide.gradientFrom, currentSide.gradientFrom)
        : currentSide.gradientFrom,
    gradientTo:
      bodySide.gradientTo !== undefined
        ? sanitizeHexColor(bodySide.gradientTo, currentSide.gradientTo)
        : currentSide.gradientTo,
  };
}

app.get('/api/admin/portal-landing', requireAdmin, (_req, res) => {
  const db = getDb();
  res.json({ ...db.portalLanding, showAdminButton: false });
});

app.put('/api/admin/portal-landing', requireAdmin, (req, res) => {
  const db = getDb();
  const body = req.body || {};
  const current = db.portalLanding;
  db.portalLanding = {
    portalBadgeText:
      body.portalBadgeText !== undefined
        ? sanitizeText(body.portalBadgeText, 80, current.portalBadgeText)
        : current.portalBadgeText,
    centerLogoUrl:
      body.centerLogoUrl !== undefined
        ? sanitizeUrl(body.centerLogoUrl, { fallback: current.centerLogoUrl })
        : current.centerLogoUrl,
    // Always keep public admin button hidden for security
    showAdminButton: false,
    hd: sanitizePortalSide(body.hd, current.hd),
    way: sanitizePortalSide(body.way, current.way),
  };
  saveDb();
  res.json(db.portalLanding);
});

app.get('/api/channels/:channelId/bootstrap', (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Kanal bulunamadı.' });
  const db = getDb();
  const channel = db.channels[channelId];
  const categories = db.categories
    .filter((c) => c.channelId === channelId && c.active)
    .sort((a, b) => a.order - b.order);
  const sliders = db.sliders
    .filter((s) => s.channelId === channelId && s.active)
    .sort((a, b) => a.order - b.order);
  const programs = db.programs.filter((p) => p.channelId === channelId && p.active);
  const episodes = db.episodes
    .filter((e) => e.channelId === channelId)
    .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || '') || b.episodeNo - a.episodeNo);
  const schedules = db.schedules
    .filter((s) => s.channelId === channelId)
    .sort((a, b) => a.dayIndex - b.dayIndex || a.startTime.localeCompare(b.startTime));
  const pages = db.pages.filter((p) => p.channelId === channelId);

  res.json({
    channel: toPublicChannel(channel),
    siblingChannel: toPublicChannel(db.channels[channelId === 'hd' ? 'way' : 'hd']),
    categories,
    sliders,
    programs,
    episodes,
    schedules,
    pages,
  });
});

app.get('/api/channels/:channelId/search', (req, res) => {
  const { channelId } = req.params;
  const q = String(req.query.q || '').trim().slice(0, 120).toLocaleLowerCase('tr-TR');
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Kanal bulunamadı.' });
  const db = getDb();
  if (!q) return res.json({ programs: [], episodes: [], schedules: [] });

  const programs = db.programs.filter(
    (p) =>
      p.channelId === channelId &&
      p.active &&
      (p.name.toLocaleLowerCase('tr-TR').includes(q) ||
        (p.description || '').toLocaleLowerCase('tr-TR').includes(q) ||
        (p.presenter || '').toLocaleLowerCase('tr-TR').includes(q))
  );
  const episodes = db.episodes.filter(
    (e) =>
      e.channelId === channelId &&
      (e.title.toLocaleLowerCase('tr-TR').includes(q) ||
        (e.description || '').toLocaleLowerCase('tr-TR').includes(q))
  );
  const schedules = db.schedules.filter(
    (s) =>
      s.channelId === channelId &&
      (s.title.toLocaleLowerCase('tr-TR').includes(q) ||
        (s.subtitle || '').toLocaleLowerCase('tr-TR').includes(q))
  );
  res.json({ programs, episodes, schedules });
});

app.post('/api/channels/:channelId/messages', ipBlockEnforcementMiddleware, contactLimiter, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Kanal bulunamadı.' });
  const b = req.body || {};
  const type = b.type === 'audience' ? 'audience' : 'contact';
  const fullName = sanitizeText(b.fullName, 120);
  const email = sanitizeText(b.email, 160);
  const phone = sanitizeText(b.phone, 25);
  const gender = sanitizeText(b.gender, 30);
  const message = sanitizeText(b.message, 3000);

  if (!fullName || !email || !message) {
    return res.status(400).json({ error: 'Ad Soyad, E-posta ve Mesaj alanları zorunludur.' });
  }
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Geçerli bir e-posta adresi girin.' });
  }
  if (phone && !isValidPhone(phone)) {
    return res.status(400).json({ error: 'Geçerli bir telefon numarası girin.' });
  }

  const db = getDb();
  const entry = {
    id: `msg-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    channelId,
    type,
    fullName,
    email,
    phone,
    gender,
    wantsResponse: Boolean(b.wantsResponse),
    message,
    createdAt: new Date().toISOString(),
    isRead: false,
  };
  db.messages.unshift(entry);
  // Prevent unbounded disk growth via spam
  if (db.messages.length > 2000) {
    db.messages = db.messages.slice(0, 2000);
  }
  saveDb();
  res.status(201).json({ ok: true, id: entry.id });
});

app.post('/api/episodes/:episodeId/view', viewLimiter, (req, res) => {
  const db = getDb();
  const ep = db.episodes.find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'Bölüm bulunamadı.' });
  ep.views = (ep.views || 0) + 1;
  saveDb();
  res.json({ views: ep.views });
});

// ==========================================
// ADMIN ENDPOINTS (ALL PROTECTED)
// ==========================================
app.get('/api/admin/overview/:channelId', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  res.json({
    channel: db.channels[channelId],
    sliders: db.sliders.filter((s) => s.channelId === channelId).sort((a, b) => a.order - b.order),
    categories: db.categories.filter((c) => c.channelId === channelId).sort((a, b) => a.order - b.order),
    programs: db.programs.filter((p) => p.channelId === channelId),
    episodes: db.episodes
      .filter((e) => e.channelId === channelId)
      .sort((a, b) => b.episodeNo - a.episodeNo),
    schedules: db.schedules
      .filter((s) => s.channelId === channelId)
      .sort((a, b) => a.dayIndex - b.dayIndex || a.startTime.localeCompare(b.startTime)),
    pages: db.pages.filter((p) => p.channelId === channelId),
    messages: db.messages.filter((m) => m.channelId === channelId),
    stats: {
      sliders: db.sliders.filter((s) => s.channelId === channelId).length,
      categories: db.categories.filter((c) => c.channelId === channelId).length,
      programs: db.programs.filter((p) => p.channelId === channelId).length,
      episodes: db.episodes.filter((e) => e.channelId === channelId).length,
      schedules: db.schedules.filter((s) => s.channelId === channelId).length,
      unreadMessages: db.messages.filter((m) => m.channelId === channelId && !m.isRead).length,
    },
  });
});

// Hardened file upload with magic-byte verification
app.post('/api/admin/upload', requireAdmin, uploadImage.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Dosya seçilmedi.' });

  const validBytes = verifyMediaMagicBytes(req.file.path, req.file.mimetype);
  if (!validBytes) {
    try {
      fs.unlinkSync(req.file.path);
    } catch {
      // Ignore cleanup errors
    }
    logSecurityEvent('upload_rejected_magic_bytes', {
      ip: getClientIp(req),
      mime: req.file.mimetype,
    });
    return res.status(400).json({ error: 'Dosya içeriği bildirilen dosya türüyle uyuşmuyor.' });
  }

  res.json({ url: `/uploads/${req.file.filename}`, filename: req.file.filename });
});

// Update Channel Settings (Live URL, branding, contact, footer)
app.put('/api/admin/channels/:channelId', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const current = db.channels[channelId];
  const body = req.body || {};

  let nextContact = current.contact;
  if (body.contact && typeof body.contact === 'object') {
    nextContact = {
      address:
        body.contact.address !== undefined
          ? sanitizeText(body.contact.address, 400)
          : current.contact.address,
      phone:
        body.contact.phone !== undefined
          ? sanitizeText(body.contact.phone, 40)
          : current.contact.phone,
      email:
        body.contact.email !== undefined
          ? sanitizeText(body.contact.email, 160)
          : current.contact.email,
      kep:
        body.contact.kep !== undefined
          ? sanitizeText(body.contact.kep, 160)
          : current.contact.kep,
      mapEmbedUrl:
        body.contact.mapEmbedUrl !== undefined
          ? sanitizeMapEmbedUrl(body.contact.mapEmbedUrl, '')
          : current.contact.mapEmbedUrl,
    };
  }

  let nextFooter = current.footer;
  if (body.footer && typeof body.footer === 'object') {
    nextFooter = {
      copyrightText:
        body.footer.copyrightText !== undefined
          ? sanitizeText(body.footer.copyrightText, 200)
          : current.footer.copyrightText,
      aboutLinks: Array.isArray(body.footer.aboutLinks)
        ? body.footer.aboutLinks.slice(0, 30).map((l, idx) => ({
            id: sanitizeText(l?.id, 60) || `${channelId}-fl-${idx}`,
            label: sanitizeText(l?.label, 120),
            url: sanitizeUrl(l?.url, { allowRelative: true, fallback: '/' }),
            isExternal: Boolean(l?.isExternal),
          }))
        : current.footer.aboutLinks,
      frequencies: Array.isArray(body.footer.frequencies)
        ? body.footer.frequencies.slice(0, 20).map((f, idx) => ({
            id: sanitizeText(f?.id, 60) || `${channelId}-fr-${idx}`,
            platform: sanitizeText(f?.platform, 80),
            channelNo: sanitizeText(f?.channelNo, 60),
            details: sanitizeText(f?.details, 200),
            image: sanitizeUrl(f?.image, { allowRelative: true, fallback: '' }),
            active: f?.active !== undefined ? Boolean(f.active) : true,
          }))
        : current.footer.frequencies,
      sisterBrands: Array.isArray(body.footer.sisterBrands)
        ? body.footer.sisterBrands.slice(0, 20).map((sb, idx) => ({
            id: sanitizeText(sb?.id, 60) || `${channelId}-sb-${idx}`,
            name: sanitizeText(sb?.name, 100),
            url: sanitizeUrl(sb?.url, { allowRelative: false, fallback: '' }),
            logo: sanitizeUrl(sb?.logo, { allowRelative: true, fallback: '' }),
          }))
        : current.footer.sisterBrands,
      socialLinks: Array.isArray(body.footer.socialLinks)
        ? body.footer.socialLinks.slice(0, 20).map((sl, idx) => ({
            id: sanitizeText(sl?.id, 60) || `${channelId}-sl-${idx}`,
            platform: sanitizeText(sl?.platform, 40),
            label: sanitizeText(sl?.label, 80),
            url: sanitizeUrl(sl?.url, { allowRelative: false, fallback: '' }),
          }))
        : current.footer.socialLinks,
    };
  }

  db.channels[channelId] = {
    ...current,
    name: body.name !== undefined ? sanitizeText(body.name, 100, current.name) : current.name,
    shortName:
      body.shortName !== undefined ? sanitizeText(body.shortName, 80, current.shortName) : current.shortName,
    tagline: body.tagline !== undefined ? sanitizeText(body.tagline, 180) : current.tagline,
    description: body.description !== undefined ? sanitizeText(body.description, 500) : current.description,
    logo: body.logo !== undefined ? sanitizeUrl(body.logo, { fallback: current.logo }) : current.logo,
    logoHorizontal:
      body.logoHorizontal !== undefined
        ? sanitizeUrl(body.logoHorizontal, { fallback: current.logoHorizontal })
        : current.logoHorizontal,
    liveSourceType:
      body.liveSourceType === 'youtube' || body.liveSourceType === 'cdn'
        ? body.liveSourceType
        : current.liveSourceType || 'youtube',
    liveYoutubeUrl:
      body.liveYoutubeUrl !== undefined
        ? sanitizeUrl(body.liveYoutubeUrl, { allowRelative: false, fallback: '' })
        : current.liveYoutubeUrl || '',
    liveStreamUrl:
      body.liveStreamUrl !== undefined
        ? sanitizeUrl(body.liveStreamUrl, { allowRelative: false, fallback: '' })
        : current.liveStreamUrl,
    liveBackupUrl:
      body.liveBackupUrl !== undefined
        ? sanitizeUrl(body.liveBackupUrl, { allowRelative: false, fallback: '' })
        : current.liveBackupUrl,
    liveTitle: body.liveTitle !== undefined ? sanitizeText(body.liveTitle, 140) : current.liveTitle,
    liveSubtitle: body.liveSubtitle !== undefined ? sanitizeText(body.liveSubtitle, 240) : current.liveSubtitle,
    livePoster:
      body.livePoster !== undefined
        ? sanitizeUrl(body.livePoster, { fallback: current.livePoster })
        : current.livePoster,
    isLiveActive: body.isLiveActive !== undefined ? Boolean(body.isLiveActive) : current.isLiveActive,
    useRelay: body.useRelay !== undefined ? Boolean(body.useRelay) : current.useRelay !== false,
    scheduleWeekTitle:
      body.scheduleWeekTitle !== undefined
        ? sanitizeText(body.scheduleWeekTitle, 120)
        : current.scheduleWeekTitle,
    contact: nextContact,
    footer: nextFooter,
  };
  saveDb();
  flushRelayCache(channelId);
  res.json(db.channels[channelId]);
});

// Admin HLS Relay Stats, Cache Flush & Upstream Health Probe
app.get('/api/admin/live-relay/:channelId/stats', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  res.json(getRelayStats(channelId));
});

app.post('/api/admin/live-relay/:channelId/flush', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  flushRelayCache(channelId);
  res.json({ ok: true, stats: getRelayStats(channelId) });
});

app.post('/api/admin/live-relay/:channelId/probe', requireAdmin, async (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const checks = await probeChannelUpstreams(db.channels[channelId]);
  res.json({ checks, stats: getRelayStats(channelId) });
});

// --- SLIDERS ---
app.post('/api/admin/:channelId/sliders', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const b = req.body || {};
  const item = {
    id: `sl-${channelId}-${Date.now()}`,
    channelId,
    title: sanitizeText(b.title, 140) || 'Yeni Slayt',
    subtitle: sanitizeText(b.subtitle, 280),
    badge: sanitizeText(b.badge, 60),
    imageUrl: sanitizeUrl(b.imageUrl, { fallback: '/assets/sliders/aziz-istanbul.png' }) || '/assets/sliders/aziz-istanbul.png',
    linkUrl: sanitizeUrl(b.linkUrl, { fallback: `/${channelId}/programlar` }) || `/${channelId}/programlar`,
    buttonText: sanitizeText(b.buttonText, 60) || 'İncele',
    order: Number(b.order) || db.sliders.filter((s) => s.channelId === channelId).length + 1,
    active: b.active !== undefined ? Boolean(b.active) : true,
  };
  db.sliders.push(item);
  saveDb();
  res.status(201).json(item);
});

app.put('/api/admin/:channelId/sliders/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const idx = db.sliders.findIndex((s) => s.id === req.params.id && s.channelId === channelId);
  if (idx === -1) return res.status(404).json({ error: 'Slayt bulunamadı.' });
  const cur = db.sliders[idx];
  const b = req.body || {};
  db.sliders[idx] = {
    id: cur.id,
    channelId,
    title: b.title !== undefined ? sanitizeText(b.title, 140, cur.title) : cur.title,
    subtitle: b.subtitle !== undefined ? sanitizeText(b.subtitle, 280) : cur.subtitle,
    badge: b.badge !== undefined ? sanitizeText(b.badge, 60) : cur.badge,
    imageUrl: b.imageUrl !== undefined ? sanitizeUrl(b.imageUrl, { fallback: cur.imageUrl }) : cur.imageUrl,
    linkUrl: b.linkUrl !== undefined ? sanitizeUrl(b.linkUrl, { fallback: cur.linkUrl }) : cur.linkUrl,
    buttonText: b.buttonText !== undefined ? sanitizeText(b.buttonText, 60, cur.buttonText) : cur.buttonText,
    order: b.order !== undefined ? Number(b.order) || cur.order : cur.order,
    active: b.active !== undefined ? Boolean(b.active) : cur.active,
  };
  saveDb();
  res.json(db.sliders[idx]);
});

app.delete('/api/admin/:channelId/sliders/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  db.sliders = db.sliders.filter((s) => !(s.id === req.params.id && s.channelId === channelId));
  saveDb();
  res.json({ ok: true });
});

// --- CATEGORIES ---
app.post('/api/admin/:channelId/categories', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const b = req.body || {};
  const name = sanitizeText(b.name, 100);
  if (!name) return res.status(400).json({ error: 'Kategori adı zorunludur.' });
  const item = {
    id: `cat-${channelId}-${Date.now()}`,
    channelId,
    name,
    slug: b.slug?.trim() ? toSlug(b.slug) : toSlug(name),
    color: sanitizeHexColor(b.color, '#0F9EA8'),
    description: sanitizeText(b.description, 300),
    order: Number(b.order) || db.categories.filter((c) => c.channelId === channelId).length + 1,
    active: b.active !== undefined ? Boolean(b.active) : true,
    showInFooter: b.showInFooter !== undefined ? Boolean(b.showInFooter) : true,
  };
  db.categories.push(item);
  saveDb();
  res.status(201).json(item);
});

app.put('/api/admin/:channelId/categories/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const idx = db.categories.findIndex((c) => c.id === req.params.id && c.channelId === channelId);
  if (idx === -1) return res.status(404).json({ error: 'Kategori bulunamadı.' });
  const cur = db.categories[idx];
  const b = req.body || {};
  const nextName = b.name !== undefined ? sanitizeText(b.name, 100, cur.name) : cur.name;
  db.categories[idx] = {
    id: cur.id,
    channelId,
    name: nextName,
    slug: b.slug !== undefined || b.name !== undefined ? toSlug(b.slug || nextName) : cur.slug,
    color: b.color !== undefined ? sanitizeHexColor(b.color, cur.color) : cur.color,
    description: b.description !== undefined ? sanitizeText(b.description, 300) : cur.description,
    order: b.order !== undefined ? Number(b.order) || cur.order : cur.order,
    active: b.active !== undefined ? Boolean(b.active) : cur.active,
    showInFooter: b.showInFooter !== undefined ? Boolean(b.showInFooter) : cur.showInFooter,
  };
  saveDb();
  res.json(db.categories[idx]);
});

app.delete('/api/admin/:channelId/categories/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  db.categories = db.categories.filter((c) => !(c.id === req.params.id && c.channelId === channelId));
  saveDb();
  res.json({ ok: true });
});

// --- PROGRAMS ---
app.post('/api/admin/:channelId/programs', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const b = req.body || {};
  const name = sanitizeText(b.name, 120);
  if (!name) return res.status(400).json({ error: 'Program adı zorunludur.' });
  const coverImage =
    sanitizeUrl(b.coverImage, { fallback: '/assets/programs/semerkand-sohbetleri.png' }) ||
    '/assets/programs/semerkand-sohbetleri.png';
  const item = {
    id: `prg-${channelId}-${Date.now()}`,
    channelId,
    categoryId:
      sanitizeText(b.categoryId, 80) || (db.categories.find((c) => c.channelId === channelId)?.id ?? ''),
    name,
    slug: b.slug?.trim() ? toSlug(b.slug) : toSlug(name),
    slogan: sanitizeText(b.slogan, 180),
    presenter: sanitizeText(b.presenter, 120),
    description: sanitizeText(b.description, 1500),
    coverImage,
    bannerImage: sanitizeUrl(b.bannerImage, { fallback: coverImage }) || coverImage,
    broadcastDay: sanitizeText(b.broadcastDay, 100),
    featured: Boolean(b.featured),
    active: b.active !== undefined ? Boolean(b.active) : true,
  };
  db.programs.push(item);
  saveDb();
  res.status(201).json(item);
});

app.put('/api/admin/:channelId/programs/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const idx = db.programs.findIndex((p) => p.id === req.params.id && p.channelId === channelId);
  if (idx === -1) return res.status(404).json({ error: 'Program bulunamadı.' });
  const cur = db.programs[idx];
  const b = req.body || {};
  const nextName = b.name !== undefined ? sanitizeText(b.name, 120, cur.name) : cur.name;
  db.programs[idx] = {
    id: cur.id,
    channelId,
    categoryId: b.categoryId !== undefined ? sanitizeText(b.categoryId, 80, cur.categoryId) : cur.categoryId,
    name: nextName,
    slug: b.slug !== undefined || b.name !== undefined ? toSlug(b.slug || nextName) : cur.slug,
    slogan: b.slogan !== undefined ? sanitizeText(b.slogan, 180) : cur.slogan,
    presenter: b.presenter !== undefined ? sanitizeText(b.presenter, 120) : cur.presenter,
    description: b.description !== undefined ? sanitizeText(b.description, 1500) : cur.description,
    coverImage: b.coverImage !== undefined ? sanitizeUrl(b.coverImage, { fallback: cur.coverImage }) : cur.coverImage,
    bannerImage:
      b.bannerImage !== undefined ? sanitizeUrl(b.bannerImage, { fallback: cur.bannerImage }) : cur.bannerImage,
    broadcastDay: b.broadcastDay !== undefined ? sanitizeText(b.broadcastDay, 100) : cur.broadcastDay,
    featured: b.featured !== undefined ? Boolean(b.featured) : cur.featured,
    active: b.active !== undefined ? Boolean(b.active) : cur.active,
  };
  saveDb();
  res.json(db.programs[idx]);
});

app.delete('/api/admin/:channelId/programs/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  db.programs = db.programs.filter((p) => !(p.id === req.params.id && p.channelId === channelId));
  db.episodes = db.episodes.filter((e) => !(e.programId === req.params.id && e.channelId === channelId));
  saveDb();
  res.json({ ok: true });
});

// --- EPISODES ---
app.post('/api/admin/:channelId/episodes', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const b = req.body || {};
  const title = sanitizeText(b.title, 180);
  if (!b.programId || !title) {
    return res.status(400).json({ error: 'Program seçimi ve bölüm başlığı zorunludur.' });
  }
  const prog = db.programs.find((p) => p.id === b.programId && p.channelId === channelId);
  if (!prog) {
    return res.status(400).json({ error: 'Seçilen program bu kanalda bulunamadı.' });
  }
  const item = {
    id: `ep-${channelId}-${Date.now()}`,
    channelId,
    programId: prog.id,
    episodeNo: Math.max(1, Number(b.episodeNo) || 1),
    title,
    description: sanitizeText(b.description, 1500),
    videoUrl: sanitizeUrl(b.videoUrl, { allowRelative: false, fallback: '' }),
    thumbnailUrl:
      sanitizeUrl(b.thumbnailUrl, { fallback: prog.coverImage }) ||
      prog.coverImage ||
      '/assets/programs/semerkand-sohbetleri.png',
    duration: sanitizeText(b.duration, 20) || '45:00',
    publishedAt: sanitizeText(b.publishedAt, 20) || new Date().toISOString().slice(0, 10),
    views: Math.max(0, Number(b.views) || 0),
    isSuggested: Boolean(b.isSuggested),
    isPopular: Boolean(b.isPopular),
  };
  db.episodes.unshift(item);
  saveDb();
  res.status(201).json(item);
});

app.put('/api/admin/:channelId/episodes/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const idx = db.episodes.findIndex((e) => e.id === req.params.id && e.channelId === channelId);
  if (idx === -1) return res.status(404).json({ error: 'Bölüm bulunamadı.' });
  const cur = db.episodes[idx];
  const b = req.body || {};
  db.episodes[idx] = {
    id: cur.id,
    channelId,
    programId: b.programId !== undefined ? sanitizeText(b.programId, 80, cur.programId) : cur.programId,
    episodeNo: b.episodeNo !== undefined ? Math.max(1, Number(b.episodeNo) || cur.episodeNo) : cur.episodeNo,
    title: b.title !== undefined ? sanitizeText(b.title, 180, cur.title) : cur.title,
    description: b.description !== undefined ? sanitizeText(b.description, 1500) : cur.description,
    videoUrl:
      b.videoUrl !== undefined
        ? sanitizeUrl(b.videoUrl, { allowRelative: false, fallback: '' })
        : cur.videoUrl,
    thumbnailUrl:
      b.thumbnailUrl !== undefined
        ? sanitizeUrl(b.thumbnailUrl, { fallback: cur.thumbnailUrl })
        : cur.thumbnailUrl,
    duration: b.duration !== undefined ? sanitizeText(b.duration, 20, cur.duration) : cur.duration,
    publishedAt: b.publishedAt !== undefined ? sanitizeText(b.publishedAt, 20, cur.publishedAt) : cur.publishedAt,
    views: b.views !== undefined ? Math.max(0, Number(b.views) || 0) : cur.views,
    isSuggested: b.isSuggested !== undefined ? Boolean(b.isSuggested) : cur.isSuggested,
    isPopular: b.isPopular !== undefined ? Boolean(b.isPopular) : cur.isPopular,
  };
  saveDb();
  res.json(db.episodes[idx]);
});

app.delete('/api/admin/:channelId/episodes/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  db.episodes = db.episodes.filter((e) => !(e.id === req.params.id && e.channelId === channelId));
  saveDb();
  res.json({ ok: true });
});

// --- WEEKLY SCHEDULE & EXCEL IMPORT ---
app.post('/api/admin/:channelId/schedule/excel-preview', requireAdmin, uploadExcel.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Excel dosyası (.xlsx) yükleyin.' });
  if (!verifyXlsxBuffer(req.file.buffer)) {
    return res.status(400).json({ error: 'Geçersiz Excel dosya içeriği.' });
  }
  try {
    const preferredSheet = typeof req.body?.sheetName === 'string' ? req.body.sheetName.slice(0, 100) : null;
    const parsed = await inspectAndParseExcel(req.file.buffer, preferredSheet);
    res.json(parsed);
  } catch {
    res.status(400).json({ error: 'Excel dosyası okunamadı. Lütfen geçerli bir .xlsx yayın akışı yükleyin.' });
  }
});

app.post('/api/admin/:channelId/schedule/excel-commit', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const { weekTitle, entries, replaceExisting = true } = req.body || {};
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 500) {
    return res.status(400).json({ error: 'İçe aktarılacak geçerli akış kaydı bulunamadı (en fazla 500 kayıt).' });
  }
  const db = getDb();
  if (replaceExisting) {
    db.schedules = db.schedules.filter((s) => s.channelId !== channelId);
  }
  const normalized = entries.map((e, idx) => ({
    id: `${channelId}-sch-${Date.now()}-${idx}`,
    channelId,
    dayIndex: Math.max(0, Math.min(6, Number(e?.dayIndex) || 0)),
    dayName: sanitizeText(e?.dayName, 30) || 'Pazartesi',
    dateStr: sanitizeText(e?.dateStr, 30),
    startTime: sanitizeText(e?.startTime, 10) || '00:00',
    endTime: sanitizeText(e?.endTime, 10) || '00:30',
    title: sanitizeText(e?.title, 180),
    subtitle: sanitizeText(e?.subtitle, 220),
    categoryName: sanitizeText(e?.categoryName, 80) || 'Genel',
    color: sanitizeHexColor(e?.color, '#0F9EA8'),
  }));
  db.schedules.push(...normalized);
  if (weekTitle) {
    db.channels[channelId].scheduleWeekTitle = sanitizeText(weekTitle, 120);
  }
  saveDb();
  res.json({ ok: true, count: normalized.length, weekTitle: db.channels[channelId].scheduleWeekTitle });
});

app.post('/api/admin/:channelId/schedules', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const b = req.body || {};
  const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  const dayIndex = Math.max(0, Math.min(6, Number(b.dayIndex) || 0));
  const item = {
    id: `${channelId}-sch-${Date.now()}`,
    channelId,
    dayIndex,
    dayName: sanitizeText(b.dayName, 30) || DAY_NAMES[dayIndex],
    dateStr: sanitizeText(b.dateStr, 30),
    startTime: sanitizeText(b.startTime, 10) || '12:00',
    endTime: sanitizeText(b.endTime, 10) || '13:00',
    title: sanitizeText(b.title, 180) || 'Yeni Yayın',
    subtitle: sanitizeText(b.subtitle, 220),
    categoryName: sanitizeText(b.categoryName, 80) || 'Dini Programlar',
    color: sanitizeHexColor(b.color, '#0F9EA8'),
  };
  db.schedules.push(item);
  saveDb();
  res.status(201).json(item);
});

app.put('/api/admin/:channelId/schedules/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const idx = db.schedules.findIndex((s) => s.id === req.params.id && s.channelId === channelId);
  if (idx === -1) return res.status(404).json({ error: 'Akış kaydı bulunamadı.' });
  const DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
  const cur = db.schedules[idx];
  const b = req.body || {};
  const dayIndex =
    b.dayIndex !== undefined ? Math.max(0, Math.min(6, Number(b.dayIndex) || 0)) : cur.dayIndex;
  db.schedules[idx] = {
    id: cur.id,
    channelId,
    dayIndex,
    dayName: DAY_NAMES[dayIndex] || cur.dayName,
    dateStr: b.dateStr !== undefined ? sanitizeText(b.dateStr, 30) : cur.dateStr,
    startTime: b.startTime !== undefined ? sanitizeText(b.startTime, 10, cur.startTime) : cur.startTime,
    endTime: b.endTime !== undefined ? sanitizeText(b.endTime, 10, cur.endTime) : cur.endTime,
    title: b.title !== undefined ? sanitizeText(b.title, 180, cur.title) : cur.title,
    subtitle: b.subtitle !== undefined ? sanitizeText(b.subtitle, 220) : cur.subtitle,
    categoryName: b.categoryName !== undefined ? sanitizeText(b.categoryName, 80, cur.categoryName) : cur.categoryName,
    color: b.color !== undefined ? sanitizeHexColor(b.color, cur.color) : cur.color,
  };
  saveDb();
  res.json(db.schedules[idx]);
});

app.delete('/api/admin/:channelId/schedules/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  db.schedules = db.schedules.filter((s) => !(s.id === req.params.id && s.channelId === channelId));
  saveDb();
  res.json({ ok: true });
});

// --- CORPORATE PAGES (XSS-sanitized HTML) ---
app.post('/api/admin/:channelId/pages', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const b = req.body || {};
  const title = sanitizeText(b.title, 160);
  if (!title) return res.status(400).json({ error: 'Sayfa başlığı zorunludur.' });
  const item = {
    id: `pg-${channelId}-${Date.now()}`,
    channelId,
    slug: toSlug(b.slug || title),
    title,
    content: sanitizeRichHtml(b.content || ''),
  };
  db.pages.push(item);
  saveDb();
  res.status(201).json(item);
});

app.put('/api/admin/:channelId/pages/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const idx = db.pages.findIndex((p) => p.id === req.params.id && p.channelId === channelId);
  if (idx === -1) return res.status(404).json({ error: 'Sayfa bulunamadı.' });
  const cur = db.pages[idx];
  const b = req.body || {};
  db.pages[idx] = {
    id: cur.id,
    channelId,
    slug: b.slug !== undefined ? toSlug(b.slug) : cur.slug,
    title: b.title !== undefined ? sanitizeText(b.title, 160, cur.title) : cur.title,
    content: b.content !== undefined ? sanitizeRichHtml(b.content) : cur.content,
  };
  saveDb();
  res.json(db.pages[idx]);
});

app.delete('/api/admin/:channelId/pages/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  db.pages = db.pages.filter((p) => !(p.id === req.params.id && p.channelId === channelId));
  saveDb();
  res.json({ ok: true });
});

// --- MESSAGES ---
app.patch('/api/admin/:channelId/messages/:id/read', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  const msg = db.messages.find((m) => m.id === req.params.id && m.channelId === channelId);
  if (!msg) return res.status(404).json({ error: 'Mesaj bulunamadı.' });
  msg.isRead = req.body?.isRead !== undefined ? Boolean(req.body.isRead) : true;
  saveDb();
  res.json(msg);
});

app.delete('/api/admin/:channelId/messages/:id', requireAdmin, (req, res) => {
  const { channelId } = req.params;
  if (!validChannel(channelId)) return res.status(404).json({ error: 'Geçersiz kanal.' });
  const db = getDb();
  db.messages = db.messages.filter((m) => !(m.id === req.params.id && m.channelId === channelId));
  saveDb();
  res.json({ ok: true });
});

// Production SPA fallback if dist exists
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Centralized error handler (never expose stack traces or raw internals)
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Dosya boyutu izin verilen sınırı aşıyor.' });
    }
    return res.status(400).json({ error: 'Dosya yükleme hatası.' });
  }
  if (err && typeof err.message === 'string' && err.message.startsWith('Yalnızca')) {
    return res.status(400).json({ error: err.message });
  }
  console.error('[SERVER_ERROR]', err?.message || err);
  res.status(500).json({ error: 'Sunucu hatası oluştu. Lütfen daha sonra tekrar deneyin.' });
});

await initDb();
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Semerkand Portal API listening on http://0.0.0.0:${PORT}`);
});

// Graceful shutdown for Coolify / Docker zero-downtime redeploys
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`[SERVER] ${sig} received, shutting down gracefully...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
