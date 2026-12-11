import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
import { openDatabase, resolveDbPath } from './database.js';

const __filename = fileURLToPath(import.meta.url);

export const SEED_ROOMS = [
  { name: 'Atlas', capacity: 4, equipment: ['Whiteboard'] },
  { name: 'Nova', capacity: 6, equipment: ['Projector', 'Whiteboard'] },
  { name: 'Orion', capacity: 8, equipment: ['TV Display'] },
  { name: 'Horizon', capacity: 10, equipment: ['Projector'] },
  { name: 'Summit', capacity: 12, equipment: ['Projector', 'Whiteboard'] },
  { name: 'Zenith', capacity: 16, equipment: ['TV Display', 'Whiteboard'] },
];

export const SEED_USERS = [
  { name: 'Ananya Sharma', email: 'ananya.sharma@roombook.io' },
  { name: 'Rahul Verma', email: 'rahul.verma@roombook.io' },
  { name: 'Priya Nair', email: 'priya.nair@roombook.io' },
];

const DEMO_PASSWORD = 'OfficePass2026';

export async function seedDatabase(db: Database.Database): Promise<void> {
  const upsertRoom = db.prepare(`
    INSERT INTO rooms (name, capacity, equipment)
    VALUES (?, ?, ?)
    ON CONFLICT (name) DO UPDATE SET
      capacity = excluded.capacity,
      equipment = excluded.equipment
  `);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash)
    VALUES (?, ?, ?)
    ON CONFLICT (email) DO NOTHING
  `);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const runSeed = db.transaction(() => {
    for (const room of SEED_ROOMS) {
      upsertRoom.run(room.name, room.capacity, JSON.stringify(room.equipment));
    }
    for (const user of SEED_USERS) {
      insertUser.run(user.name, user.email.toLowerCase(), passwordHash);
    }
  });

  runSeed();
}

async function run() {
  const dbPath = resolveDbPath();
  const db = openDatabase(dbPath);
  try {
    await seedDatabase(db);
    console.log('Database seeded successfully with 6 rooms and 3 users.');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Database seeding failed:', message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  run();
}
