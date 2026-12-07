import { initDb } from './db.js';

const db = await initDb(true);
console.log(
  `Database seeded! HD schedules: ${db.schedules.filter((s) => s.channelId === 'hd').length}, WAY schedules: ${db.schedules.filter((s) => s.channelId === 'way').length}`
);
