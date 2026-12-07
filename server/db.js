import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { buildInitialDatabase, getDefaultPortalLanding } from './seedData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.resolve(__dirname, '../data/db.json');
const BOOTSTRAP_DB_PATH = path.resolve(__dirname, '../bootstrap-data/db.json');

let cache = null;

export async function initDb(forceReset = false) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  // When running in Docker/Coolify with an empty persistent /app/data volume,
  // bootstrap db.json from the image's bundled copy on first boot.
  if (!forceReset && !fs.existsSync(DB_PATH) && fs.existsSync(BOOTSTRAP_DB_PATH)) {
    fs.copyFileSync(BOOTSTRAP_DB_PATH, DB_PATH);
  }
  if (!forceReset && fs.existsSync(DB_PATH)) {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    cache = JSON.parse(raw);
    let mutated = false;
    if (!cache.portalLanding) {
      cache.portalLanding = getDefaultPortalLanding();
      mutated = true;
    } else if (cache.portalLanding.showAdminButton !== false) {
      cache.portalLanding.showAdminButton = false;
      mutated = true;
    }
    // Normalize admin users (supports multiple authorized admin users added by admin)
    if (!Array.isArray(cache.users)) {
      cache.users = [];
      mutated = true;
    }
    for (const u of cache.users) {
      if (typeof u.tokenVersion !== 'number') {
        u.tokenVersion = 1;
        mutated = true;
      }
      if (typeof u.email !== 'string') {
        u.email = 'muhammedsalih.ozer@semerkand.tv';
        mutated = true;
      }
      if (typeof u.phone !== 'string') {
        u.phone = '';
        mutated = true;
      }
      if (typeof u.active !== 'boolean') {
        u.active = true;
        mutated = true;
      }
      if (typeof u.mustChangePassword !== 'boolean') {
        u.mustChangePassword = false;
        mutated = true;
      }
      if (!u.role) {
        u.role = 'admin';
        mutated = true;
      }
    }
    if (!Array.isArray(cache.blockedIps)) {
      cache.blockedIps = [];
      mutated = true;
    }
    if (!Array.isArray(cache.securityLogs)) {
      cache.securityLogs = [];
      mutated = true;
    }
    if (cache.channels) {
      for (const chKey of ['hd', 'way']) {
        const ch = cache.channels[chKey];
        if (!ch) continue;
        if (ch.liveSourceType !== 'cdn' && ch.liveSourceType !== 'youtube') {
          ch.liveSourceType = 'youtube';
          mutated = true;
        }
        if (typeof ch.liveYoutubeUrl !== 'string') {
          ch.liveYoutubeUrl = '';
          mutated = true;
        }
      }
    }
    if (mutated) saveDb();
    return cache;
  }
  cache = await buildInitialDatabase();
  saveDb();
  return cache;
}

export function getDb() {
  if (!cache) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return cache;
}

export function saveDb() {
  if (!cache) return;
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cache, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function toSlug(str = '') {
  const trMap = {
    ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', İ: 'i', I: 'i',
    ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u',
    â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u',
  };
  return String(str)
    .split('')
    .map((ch) => trMap[ch] || ch)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
