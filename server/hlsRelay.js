import { getClientIp } from './security.js';

const PLAYLIST_TTL_MS = 1500; // 1.5s RAM cache for live playlists (safe for 2-6s target durations)
const SEGMENT_TTL_MS = 90 * 1000; // 90s RAM TTL for immutable .ts/.m4s segments
const MAX_CHANNEL_CACHE_BYTES = 128 * 1024 * 1024; // 128 MB per channel
const MAX_CHANNEL_SEGMENTS = 32;
const MAX_SINGLE_SEGMENT_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
const PRIMARY_COOLDOWN_MS = 15 * 1000; // Wait 15s before re-probing failed primary when backup is healthy
const ALLOWED_EXT_RE = /\.(m3u8|ts|m4s|mp4|aac|fmp4|key)$/i;

const channelStates = new Map();

function getChannelState(channelId) {
  let state = channelStates.get(channelId);
  if (!state) {
    state = {
      playlistCache: null,
      playlistInFlight: null,
      activeSourceUrl: null,
      activeBaseUrl: null,
      activeSourceRole: 'offline', // 'primary' | 'backup' | 'offline'
      primaryCooldownUntil: 0,
      segmentCache: new Map(), // relPath -> { buffer, contentType, size, cachedAt, lastAccessed }
      segmentInFlight: new Map(), // relPath -> Promise
      cacheBytes: 0,
      recentViewers: new Map(), // ip -> lastSeenTs
      stats: {
        upstreamRequests: 0,
        upstreamBytes: 0,
        clientRequests: 0,
        clientBytes: 0,
        cacheHits: 0,
        cacheMisses: 0,
        coalescedHits: 0,
        failovers: 0,
        lastSuccessAt: null,
        lastError: null,
        lastErrorAt: null,
      },
    };
    channelStates.set(channelId, state);
  }
  return state;
}

// Periodic janitor to evict expired segments & stale viewer counters
const janitor = setInterval(() => {
  const now = Date.now();
  for (const state of channelStates.values()) {
    for (const [key, entry] of state.segmentCache.entries()) {
      if (now - entry.cachedAt > SEGMENT_TTL_MS) {
        state.cacheBytes = Math.max(0, state.cacheBytes - entry.size);
        state.segmentCache.delete(key);
      }
    }
    for (const [ip, ts] of state.recentViewers.entries()) {
      if (now - ts > 20 * 1000) {
        state.recentViewers.delete(ip);
      }
    }
  }
}, 10 * 1000);
if (janitor.unref) janitor.unref();

function trackViewer(state, req) {
  const ip = getClientIp(req);
  state.recentViewers.set(ip, Date.now());
}

function getBaseDirUrl(playlistUrl) {
  const u = new URL(playlistUrl);
  const slashIdx = u.pathname.lastIndexOf('/');
  u.pathname = slashIdx >= 0 ? u.pathname.slice(0, slashIdx + 1) : '/';
  u.search = '';
  u.hash = '';
  return u.href;
}

function toSafeRelativePath(rawRef, currentPlaylistUrl, rootBaseUrl) {
  try {
    const resolved = new URL(rawRef, currentPlaylistUrl);
    const root = new URL(rootBaseUrl);
    // Security: strictly enforce same origin & prevent leaving root directory tree
    if (resolved.origin !== root.origin) return null;
    if (!resolved.pathname.startsWith(root.pathname)) return null;
    const rel = resolved.pathname.slice(root.pathname.length);
    if (!rel || rel.includes('..') || rel.startsWith('/') || rel.includes('\\')) return null;
    if (!ALLOWED_EXT_RE.test(rel)) return null;
    return rel + (resolved.search || '');
  } catch {
    return null;
  }
}

function rewritePlaylist(rawText, channelId, currentPlaylistUrl, rootBaseUrl) {
  const lines = rawText.split(/\r?\n/);
  const mediaRefs = [];

  const rewritten = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    // Rewrite URI="..." inside #EXT-X-MAP / #EXT-X-KEY / #EXT-X-MEDIA tags
    if (trimmed.startsWith('#')) {
      if (trimmed.includes('URI="')) {
        return line.replace(/URI="([^"]+)"/g, (full, rawUri) => {
          const rel = toSafeRelativePath(rawUri, currentPlaylistUrl, rootBaseUrl);
          if (!rel) return full;
          return `URI="/api/live/${channelId}/seg/${encodePathSegments(rel)}"`;
        });
      }
      return line;
    }

    const rel = toSafeRelativePath(trimmed, currentPlaylistUrl, rootBaseUrl);
    if (!rel) return line;
    mediaRefs.push(rel);
    return `/api/live/${channelId}/seg/${encodePathSegments(rel)}`;
  });

  return {
    body: rewritten.join('\n'),
    mediaRefs,
  };
}

function encodePathSegments(relWithQuery) {
  const [pathname, query] = relWithQuery.split('?');
  const encodedPath = pathname
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return query ? `${encodedPath}?${query}` : encodedPath;
}

function validateRequestedRelPath(relPath) {
  if (!relPath || typeof relPath !== 'string') return null;
  const cleaned = relPath.replace(/^\/+/, '');
  if (!cleaned || cleaned.length > 300) return null;
  if (cleaned.includes('..') || cleaned.includes('\\') || cleaned.includes('\0')) return null;
  if (/^[a-zA-Z]+:\/\//.test(cleaned)) return null;
  if (!ALLOWED_EXT_RE.test(cleaned.split('?')[0])) return null;
  return cleaned;
}

function evictSegmentsIfNeeded(state) {
  while (
    (state.cacheBytes > MAX_CHANNEL_CACHE_BYTES || state.segmentCache.size > MAX_CHANNEL_SEGMENTS) &&
    state.segmentCache.size > 0
  ) {
    // Evict least-recently-accessed segment
    let oldestKey = null;
    let oldestTs = Infinity;
    for (const [k, v] of state.segmentCache.entries()) {
      if (v.lastAccessed < oldestTs) {
        oldestTs = v.lastAccessed;
        oldestKey = k;
      }
    }
    if (!oldestKey) break;
    const removed = state.segmentCache.get(oldestKey);
    if (removed) {
      state.cacheBytes = Math.max(0, state.cacheBytes - removed.size);
      state.segmentCache.delete(oldestKey);
    }
  }
}

async function fetchUpstreamPlaylist(url, state) {
  state.stats.upstreamRequests += 1;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(4500),
    headers: { 'User-Agent': 'Semerkand-HLS-OriginShield/1.0' },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  state.stats.upstreamBytes += Buffer.byteLength(text, 'utf-8');
  const trimmed = text.trim();
  if (!trimmed || !trimmed.startsWith('#EXTM3U')) {
    throw new Error('Geçersiz veya boş HLS oynatma listesi (akış yok)');
  }
  return text;
}

function buildSourceCandidates(channel, state) {
  const primary = (channel?.liveStreamUrl || '').trim();
  const backup = (channel?.liveBackupUrl || '').trim();
  const candidates = [];
  const now = Date.now();

  const primaryInCooldown = backup && state.primaryCooldownUntil > now;

  if (primary && !primaryInCooldown) {
    candidates.push({ role: 'primary', url: primary });
  }
  if (backup && backup !== primary) {
    candidates.push({ role: 'backup', url: backup });
  }
  if (primary && primaryInCooldown) {
    // Still keep primary as last resort if backup also fails
    candidates.push({ role: 'primary', url: primary });
  }
  return candidates;
}

async function pullMasterPlaylist(channelId, channel, state) {
  const candidates = buildSourceCandidates(channel, state);
  if (candidates.length === 0) {
    state.activeSourceRole = 'offline';
    state.stats.lastError = 'Canlı yayın kaynak URL tanımlı değil.';
    state.stats.lastErrorAt = new Date().toISOString();
    throw new Error(state.stats.lastError);
  }

  let lastErr = null;
  for (const cand of candidates) {
    try {
      const rawText = await fetchUpstreamPlaylist(cand.url, state);
      const baseDirUrl = getBaseDirUrl(cand.url);
      const { body, mediaRefs } = rewritePlaylist(rawText, channelId, cand.url, baseDirUrl);

      const previousRole = state.activeSourceRole;
      if (cand.role === 'backup' && previousRole === 'primary') {
        state.stats.failovers += 1;
      }
      if (cand.role === 'primary') {
        state.primaryCooldownUntil = 0;
      } else if (cand.role === 'backup' && channel.liveStreamUrl) {
        state.primaryCooldownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
      }

      // If upstream origin switched, flush old segments so filenames never collide
      if (state.activeBaseUrl && state.activeBaseUrl !== baseDirUrl) {
        state.segmentCache.clear();
        state.cacheBytes = 0;
      }

      state.activeSourceUrl = cand.url;
      state.activeBaseUrl = baseDirUrl;
      state.activeSourceRole = cand.role;
      state.stats.lastSuccessAt = new Date().toISOString();
      state.stats.lastError = null;

      const entry = {
        body,
        bytes: Buffer.byteLength(body, 'utf-8'),
        contentType: 'application/vnd.apple.mpegurl; charset=utf-8',
        fetchedAt: Date.now(),
        sourceRole: cand.role,
        mediaRefs,
      };
      state.playlistCache = entry;

      // Pre-warm newest .ts segment asynchronously in background (zero client wait)
      const lastRef = mediaRefs[mediaRefs.length - 1];
      if (lastRef && /\.ts(\?|$)/i.test(lastRef)) {
        prefetchSegment(channelId, state, lastRef).catch(() => {});
      }

      return entry;
    } catch (err) {
      lastErr = err;
    }
  }

  state.activeSourceRole = 'offline';
  state.stats.lastError = lastErr?.message || 'Yayın kaynağına ulaşılamadı.';
  state.stats.lastErrorAt = new Date().toISOString();
  throw lastErr || new Error('Yayın kaynağına ulaşılamadı.');
}

async function fetchSegmentFromUpstream(channelId, state, relPath) {
  if (!state.activeBaseUrl) {
    throw new Error('Aktif yayın kaynağı yok.');
  }

  const upstreamUrl = new URL(relPath, state.activeBaseUrl).href;
  const rootUrl = new URL(state.activeBaseUrl);
  const resolved = new URL(upstreamUrl);
  if (resolved.origin !== rootUrl.origin || !resolved.pathname.startsWith(rootUrl.pathname)) {
    throw new Error('Geçersiz segment yolu.');
  }

  state.stats.upstreamRequests += 1;
  const res = await fetch(upstreamUrl, {
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'Semerkand-HLS-OriginShield/1.0' },
  });
  if (!res.ok) {
    throw new Error(`Segment HTTP ${res.status}`);
  }

  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (ct.includes('text/html')) {
    throw new Error('Beklenmeyen HTML segment yanıtı');
  }

  // Handle nested variant playlists (.m3u8) cleanly with URL rewriting
  if (/\.m3u8(\?|$)/i.test(relPath)) {
    const rawText = await res.text();
    const trimmed = rawText.trim();
    if (!trimmed.startsWith('#EXTM3U')) {
      throw new Error('Geçersiz alt oynatma listesi');
    }
    const { body } = rewritePlaylist(rawText, channelId, upstreamUrl, state.activeBaseUrl);
    const buffer = Buffer.from(body, 'utf-8');
    state.stats.upstreamBytes += buffer.length;
    return {
      buffer,
      contentType: 'application/vnd.apple.mpegurl; charset=utf-8',
      size: buffer.length,
      isPlaylist: true,
    };
  }

  const arrBuf = await res.arrayBuffer();
  if (arrBuf.byteLength === 0 || arrBuf.byteLength > MAX_SINGLE_SEGMENT_BYTES) {
    throw new Error('Geçersiz segment boyutu');
  }
  const buffer = Buffer.from(arrBuf);
  state.stats.upstreamBytes += buffer.length;

  let contentType = res.headers.get('content-type') || 'video/mp2t';
  if (/\.ts(\?|$)/i.test(relPath)) contentType = 'video/mp2t';
  else if (/\.m4s(\?|$)/i.test(relPath)) contentType = 'video/iso.segment';
  else if (/\.mp4(\?|$)/i.test(relPath)) contentType = 'video/mp4';

  return {
    buffer,
    contentType,
    size: buffer.length,
    isPlaylist: false,
  };
}

async function getOrFetchSegment(channelId, state, relPath) {
  const now = Date.now();
  const isSubPlaylist = /\.m3u8(\?|$)/i.test(relPath);
  const ttl = isSubPlaylist ? PLAYLIST_TTL_MS : SEGMENT_TTL_MS;

  const cached = state.segmentCache.get(relPath);
  if (cached && now - cached.cachedAt < ttl) {
    cached.lastAccessed = now;
    return { entry: cached, cacheStatus: 'HIT' };
  }

  // Single-flight coalescing: share one upstream fetch across all concurrent viewers
  let inFlight = state.segmentInFlight.get(relPath);
  let wasCoalesced = Boolean(inFlight);
  if (!inFlight) {
    state.stats.cacheMisses += 1;
    inFlight = fetchSegmentFromUpstream(channelId, state, relPath)
      .then((fetched) => {
        const prev = state.segmentCache.get(relPath);
        if (prev) state.cacheBytes = Math.max(0, state.cacheBytes - prev.size);

        const entry = {
          buffer: fetched.buffer,
          contentType: fetched.contentType,
          size: fetched.size,
          isPlaylist: fetched.isPlaylist,
          cachedAt: Date.now(),
          lastAccessed: Date.now(),
        };
        state.segmentCache.set(relPath, entry);
        state.cacheBytes += entry.size;
        evictSegmentsIfNeeded(state);
        return entry;
      })
      .finally(() => {
        state.segmentInFlight.delete(relPath);
      });
    state.segmentInFlight.set(relPath, inFlight);
  }

  const entry = await inFlight;
  return { entry, cacheStatus: wasCoalesced ? 'COALESCED' : 'MISS' };
}

async function prefetchSegment(channelId, state, relPath) {
  const safe = validateRequestedRelPath(relPath);
  if (!safe) return;
  if (state.segmentCache.has(safe) || state.segmentInFlight.has(safe)) return;
  await getOrFetchSegment(channelId, state, safe);
}

// ==========================================
// EXPRESS ROUTE HANDLERS
// ==========================================
export async function handleLivePlaylist(req, res, channelId, channel) {
  const state = getChannelState(channelId);
  trackViewer(state, req);
  state.stats.clientRequests += 1;

  if (!channel?.isLiveActive) {
    return res.status(503).json({ error: 'Bu kanalda canlı yayın şu an kapalı.' });
  }

  const now = Date.now();
  let entry = null;
  let cacheStatus = 'MISS';

  if (state.playlistCache && now - state.playlistCache.fetchedAt < PLAYLIST_TTL_MS) {
    entry = state.playlistCache;
    cacheStatus = 'HIT';
    state.stats.cacheHits += 1;
  } else {
    try {
      let inFlight = state.playlistInFlight;
      if (inFlight) {
        cacheStatus = 'COALESCED';
        state.stats.cacheHits += 1;
        state.stats.coalescedHits += 1;
      } else {
        state.stats.cacheMisses += 1;
        inFlight = pullMasterPlaylist(channelId, channel, state).finally(() => {
          state.playlistInFlight = null;
        });
        state.playlistInFlight = inFlight;
      }
      entry = await inFlight;
    } catch {
      // Stale-if-error grace fallback (up to 8s) so brief encoder hiccups don't drop viewers
      if (state.playlistCache && now - state.playlistCache.fetchedAt < 8000) {
        entry = state.playlistCache;
        cacheStatus = 'STALE';
      } else {
        return res.status(503).json({ error: 'Canlı yayın akışına şu an ulaşılamıyor.' });
      }
    }
  }

  state.stats.clientBytes += entry.bytes;
  res.setHeader('Content-Type', entry.contentType);
  res.setHeader('Cache-Control', 'public, max-age=1, s-maxage=1, stale-while-revalidate=2');
  res.setHeader('X-Relay-Cache', cacheStatus);
  res.setHeader('X-Relay-Source', entry.sourceRole || 'primary');
  res.send(entry.body);
}

export async function handleLiveSegment(req, res, channelId, channel, rawRelPath) {
  const state = getChannelState(channelId);
  trackViewer(state, req);
  state.stats.clientRequests += 1;

  const safeRelPath = validateRequestedRelPath(rawRelPath);
  if (!safeRelPath) {
    return res.status(400).json({ error: 'Geçersiz segment isteği.' });
  }

  // Ensure activeBaseUrl is initialized (e.g. if a viewer requests a segment right after restart)
  if (!state.activeBaseUrl) {
    try {
      await pullMasterPlaylist(channelId, channel, state);
    } catch {
      return res.status(503).json({ error: 'Yayın kaynağı hazır değil.' });
    }
  }

  try {
    const { entry, cacheStatus } = await getOrFetchSegment(channelId, state, safeRelPath);
    if (cacheStatus === 'HIT' || cacheStatus === 'COALESCED') {
      state.stats.cacheHits += 1;
      if (cacheStatus === 'COALESCED') state.stats.coalescedHits += 1;
    }

    res.setHeader('Content-Type', entry.contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Relay-Cache', cacheStatus);
    res.setHeader('X-Relay-Source', state.activeSourceRole || 'primary');
    res.setHeader(
      'Cache-Control',
      entry.isPlaylist
        ? 'public, max-age=1, s-maxage=1'
        : 'public, max-age=60, s-maxage=120, immutable'
    );

    // Support HTTP Range requests for Safari / iOS native HLS players
    const rangeHeader = req.headers.range;
    if (rangeHeader && !entry.isPlaylist) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (m) {
        const total = entry.size;
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
        if (start <= end && start < total) {
          const chunk = entry.buffer.subarray(start, end + 1);
          state.stats.clientBytes += chunk.length;
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(chunk.length));
          return res.send(chunk);
        }
      }
    }

    state.stats.clientBytes += entry.size;
    res.setHeader('Content-Length', String(entry.size));
    res.send(entry.buffer);
  } catch {
    res.status(502).json({ error: 'Video segmenti alınamadı.' });
  }
}

export function getRelayStats(channelId) {
  const state = getChannelState(channelId);
  const now = Date.now();
  let activeViewers = 0;
  for (const ts of state.recentViewers.values()) {
    if (now - ts <= 20 * 1000) activeViewers += 1;
  }

  const totalHandled = state.stats.cacheHits + state.stats.cacheMisses;
  const cacheHitRatioPct =
    totalHandled > 0 ? Math.round((state.stats.cacheHits / totalHandled) * 1000) / 10 : 0;
  const bandwidthSavedBytes = Math.max(0, state.stats.clientBytes - state.stats.upstreamBytes);
  const offloadFactor =
    state.stats.upstreamBytes > 0
      ? Math.round((state.stats.clientBytes / state.stats.upstreamBytes) * 10) / 10
      : 0;

  return {
    channelId,
    activeSourceRole: state.activeSourceRole,
    activeSourceUrl: state.activeSourceUrl,
    activeViewers,
    cachedSegments: state.segmentCache.size,
    cacheSizeBytes: state.cacheBytes,
    upstreamRequests: state.stats.upstreamRequests,
    upstreamBytes: state.stats.upstreamBytes,
    clientRequests: state.stats.clientRequests,
    clientBytes: state.stats.clientBytes,
    bandwidthSavedBytes,
    offloadFactor,
    cacheHits: state.stats.cacheHits,
    cacheMisses: state.stats.cacheMisses,
    coalescedHits: state.stats.coalescedHits,
    cacheHitRatioPct,
    failovers: state.stats.failovers,
    lastSuccessAt: state.stats.lastSuccessAt,
    lastError: state.stats.lastError,
    lastErrorAt: state.stats.lastErrorAt,
  };
}

export function flushRelayCache(channelId) {
  const state = getChannelState(channelId);
  state.playlistCache = null;
  state.segmentCache.clear();
  state.cacheBytes = 0;
  state.primaryCooldownUntil = 0;
}

export async function probeChannelUpstreams(channel) {
  const checks = [];
  const list = [
    { role: 'primary', url: (channel?.liveStreamUrl || '').trim() },
    { role: 'backup', url: (channel?.liveBackupUrl || '').trim() },
  ].filter((x) => x.url);

  for (const item of list) {
    const t0 = Date.now();
    try {
      const res = await fetch(item.url, {
        signal: AbortSignal.timeout(4500),
        headers: { 'User-Agent': 'Semerkand-HLS-Probe/1.0' },
      });
      const text = await res.text();
      const ms = Date.now() - t0;
      const trimmed = text.trim();
      const ok = res.ok && trimmed.startsWith('#EXTM3U');
      checks.push({
        role: item.role,
        url: item.url,
        ok,
        status: res.status,
        latencyMs: ms,
        detail: ok
          ? `Aktif HLS akışı (${trimmed.split(/\r?\n/).length} satır)`
          : !res.ok
            ? `HTTP ${res.status}`
            : trimmed.length === 0
              ? 'Boş yanıt (0 bayt — encoder yayını kapalı olabilir)'
              : 'Geçersiz yanıt (#EXTM3U yerine HTML/metin döndü)',
      });
    } catch (err) {
      checks.push({
        role: item.role,
        url: item.url,
        ok: false,
        status: 0,
        latencyMs: Date.now() - t0,
        detail: err?.name === 'TimeoutError' ? 'Zaman aşımı (4.5 sn)' : err?.message || 'Bağlantı hatası',
      });
    }
  }
  return checks;
}
