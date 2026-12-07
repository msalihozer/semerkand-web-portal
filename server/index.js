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
  getAllowedOrigins,
  getClientIp,
  getJwtSecret,
  isStrongPassword,
  isValidEmail,
  isValidPhone,
  isValidUsername,
  logSecurityEvent,
  parseCookies,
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
  app.set('trust proxy', true);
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

// General API rate limiter (excludes high-frequency HLS live segment routes)
const generalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  keyPrefix: 'api',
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
// RATE LIMITERS & BRUTE-FORCE LOCKOUT
// ==========================================
const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'login',
  message: 'Çok fazla giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.',
});

const contactLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyPrefix: 'contact',
  message: 'Kısa sürede çok fazla mesaj gönderdiniz. Lütfen daha sonra tekrar deneyin.',
});

const viewLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 60,
  keyPrefix: 'view',
});

// Track consecutive login failures per IP for temporary lockout
const loginFailures = new Map();
const MAX_CONSECUTIVE_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function checkLoginLockout(ip) {
  const rec = loginFailures.get(ip);
  if (!rec) return null;
  if (rec.lockedUntil && Date.now() < rec.lockedUntil) {
    return Math.ceil((rec.lockedUntil - Date.now()) / 1000);
  }
  if (rec.lockedUntil && Date.now() >= rec.lockedUntil) {
    loginFailures.delete(ip);
  }
  return null;
}

function recordLoginFailure(ip) {
  const prev = loginFailures.get(ip) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  const lockedUntil = nextCount >= MAX_CONSECUTIVE_FAILURES ? Date.now() + LOCKOUT_MS : 0;
  loginFailures.set(ip, { count: nextCount, lockedUntil });
  return lockedUntil > 0;
}

function clearLoginFailures(ip) {
  loginFailures.delete(ip);
}

// ==========================================
// SINGLE-ADMIN AUTH HELPERS
// ==========================================
function getSingleAdmin(db) {
  if (!Array.isArray(db.users) || db.users.length === 0) return null;
  return db.users[0];
}

function safeAdminUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName || 'Yayın Yöneticisi',
    email: user.email || '',
    phone: user.phone || '',
    role: 'superadmin',
    updatedAt: user.updatedAt || null,
  };
}

function signAdminToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      tv: typeof user.tokenVersion === 'number' ? user.tokenVersion : 1,
      role: 'superadmin',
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
    const db = getDb();
    const admin = getSingleAdmin(db);
    if (
      !admin ||
      payload.sub !== admin.id ||
      payload.role !== 'superadmin' ||
      payload.tv !== (admin.tokenVersion ?? 1)
    ) {
      clearSessionCookie(req, res);
      return res.status(401).json({ error: 'Oturum süresi doldu veya geçersiz.' });
    }
    req.adminRecord = admin;
    req.adminUser = safeAdminUser(admin);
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
// AUTH & ADMIN ACCOUNT ENDPOINTS
// ==========================================
app.post('/api/auth/login', loginLimiter, (req, res) => {
  const ip = getClientIp(req);
  const lockedSec = checkLoginLockout(ip);
  if (lockedSec) {
    res.setHeader('Retry-After', String(lockedSec));
    return res.status(429).json({
      error: `Çok fazla hatalı deneme nedeniyle giriş geçici olarak kilitlendi. Lütfen ${Math.ceil(lockedSec / 60)} dakika sonra tekrar deneyin.`,
    });
  }

  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!rawUsername || !rawPassword || rawUsername.length > 64 || rawPassword.length > 128) {
    return res.status(400).json({ error: 'Kullanıcı adı ve şifre zorunludur.' });
  }

  const db = getDb();
  const admin = getSingleAdmin(db);

  // Constant-time-style password check even when username does not match
  const usernameMatches = Boolean(admin && admin.username === rawUsername);
  const hashToCheck = usernameMatches ? admin.passwordHash : DUMMY_BCRYPT_HASH;
  const passwordMatches = bcrypt.compareSync(rawPassword, hashToCheck);

  if (!usernameMatches || !passwordMatches) {
    const justLocked = recordLoginFailure(ip);
    logSecurityEvent('login_failed', { ip, locked: justLocked });
    return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
  }

  clearLoginFailures(ip);
  const token = signAdminToken(admin);
  setSessionCookie(req, res, token);
  logSecurityEvent('login_success', { ip, userId: admin.id });

  res.json({
    ok: true,
    user: safeAdminUser(admin),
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
      const admin = getSingleAdmin(db);
      if (admin && payload.sub === admin.id) {
        admin.tokenVersion = (admin.tokenVersion ?? 1) + 1;
        saveDb();
        logSecurityEvent('logout', { ip: getClientIp(req), userId: admin.id });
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
    logSecurityEvent('profile_update_denied', { ip: getClientIp(req), userId: admin.id });
    return res.status(400).json({ error: 'Mevcut şifre doğrulanamadı.' });
  }

  const nextUsername = typeof username === 'string' ? username.trim() : admin.username;
  const nextDisplayName =
    typeof displayName === 'string' ? sanitizeText(displayName, 80, admin.displayName) : admin.displayName;
  const nextEmail = typeof email === 'string' ? email.trim() : admin.email;
  const nextPhone = typeof phone === 'string' ? phone.trim() : admin.phone;

  if (!isValidUsername(nextUsername)) {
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

  const usernameChanged = nextUsername !== admin.username;
  admin.username = nextUsername;
  admin.displayName = nextDisplayName;
  admin.email = nextEmail;
  admin.phone = nextPhone;
  admin.updatedAt = new Date().toISOString();

  if (usernameChanged) {
    admin.tokenVersion = (admin.tokenVersion ?? 1) + 1;
  }

  saveDb();

  if (usernameChanged) {
    const freshToken = signAdminToken(admin);
    setSessionCookie(req, res, freshToken);
  }

  logSecurityEvent('profile_updated', {
    ip: getClientIp(req),
    userId: admin.id,
    usernameChanged,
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
    logSecurityEvent('password_change_denied', { ip: getClientIp(req), userId: admin.id });
    return res.status(400).json({ error: 'Mevcut şifre doğrulanamadı.' });
  }

  admin.passwordHash = bcrypt.hashSync(newPassword, 12);
  admin.tokenVersion = (admin.tokenVersion ?? 1) + 1;
  admin.updatedAt = new Date().toISOString();
  saveDb();

  // Issue fresh cookie for current session while invalidating all prior sessions
  const freshToken = signAdminToken(admin);
  setSessionCookie(req, res, freshToken);
  logSecurityEvent('password_changed', { ip: getClientIp(req), userId: admin.id });

  res.json({
    ok: true,
    message: 'Şifreniz başarıyla güncellendi ve önceki oturumlar sonlandırıldı.',
  });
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

app.post('/api/channels/:channelId/messages', contactLimiter, (req, res) => {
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
