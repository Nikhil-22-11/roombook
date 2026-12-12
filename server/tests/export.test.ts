import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { initializeSchema } from '../src/db/init.js';
import { seedDatabase } from '../src/db/seed.js';

const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'roombook-export-test-'));
const TEST_DB_PATH = path.join(TEMP_DIR, 'roombook-live.db');

let db: Database.Database;
let app: ReturnType<typeof createApp>;
const originalExportKey = process.env.DATABASE_EXPORT_KEY;

function binaryParser(
  res: NodeJS.ReadableStream,
  callback: (err: Error | null, data: Buffer) => void
) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
  res.on('error', (err: Error) => callback(err, Buffer.alloc(0)));
}

beforeAll(async () => {
  db = openDatabase(TEST_DB_PATH);
  await initializeSchema(db);
  await seedDatabase(db);

  // Insert a sample booking in WAL mode to verify WAL data + FK relationships are exported
  const startMs = Date.now() + 3_600_000;
  const endMs = startMs + 3_600_000;
  db.prepare(
    'INSERT INTO bookings (room_id, organiser_id, title, start_time, end_time) VALUES (?, ?, ?, ?, ?)'
  ).run(1, 1, 'WAL Snapshot Verification', startMs, endMs);

  app = createApp(() => db);
});

afterEach(() => {
  if (originalExportKey === undefined) {
    delete process.env.DATABASE_EXPORT_KEY;
  } else {
    process.env.DATABASE_EXPORT_KEY = originalExportKey;
  }
});

afterAll(() => {
  db.close();
  fs.rmSync(TEMP_DIR, { recursive: true, force: true });
});

describe('GET /api/internal/database/export', () => {
  it('disables the endpoint (404) when DATABASE_EXPORT_KEY is not configured', async () => {
    delete process.env.DATABASE_EXPORT_KEY;

    const res = await request(app)
      .get('/api/internal/database/export')
      .set('Authorization', 'Bearer any-token');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects missing or invalid Authorization Bearer tokens with 401', async () => {
    process.env.DATABASE_EXPORT_KEY = 'super-secret-export-key-123';

    const missingRes = await request(app).get('/api/internal/database/export');
    expect(missingRes.status).toBe(401);

    const wrongSchemeRes = await request(app)
      .get('/api/internal/database/export')
      .set('Authorization', 'Basic super-secret-export-key-123');
    expect(wrongSchemeRes.status).toBe(401);

    const wrongKeyRes = await request(app)
      .get('/api/internal/database/export')
      .set('Authorization', 'Bearer wrong-key');
    expect(wrongKeyRes.status).toBe(401);
  });

  it('exports a sanitised SQLite snapshot with relationships preserved when authorised', async () => {
    process.env.DATABASE_EXPORT_KEY = 'super-secret-export-key-123';

    const res = await request(app)
      .get('/api/internal/database/export')
      .set('Authorization', 'Bearer super-secret-export-key-123')
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toBe('attachment; filename="roombook-export.db"');
    expect(res.headers['cache-control']).toContain('no-store');

    const exportedPath = path.join(TEMP_DIR, 'downloaded-export.db');
    fs.writeFileSync(exportedPath, res.body as Buffer);

    const exportedDb = new Database(exportedPath, { readonly: true });
    try {
      const users = exportedDb
        .prepare('SELECT id, name, email, password_hash FROM users ORDER BY id ASC')
        .all() as Array<{ id: number; name: string; email: string; password_hash: string }>;

      expect(users).toHaveLength(3);
      for (const u of users) {
        expect(u.password_hash).toBe('[REDACTED]');
      }

      const rooms = exportedDb.prepare('SELECT COUNT(*) AS count FROM rooms').get() as {
        count: number;
      };
      expect(rooms.count).toBe(6);

      const joinedBookings = exportedDb
        .prepare(
          `SELECT b.title, r.name AS room_name, u.name AS organiser_name
           FROM bookings b
           JOIN rooms r ON r.id = b.room_id
           JOIN users u ON u.id = b.organiser_id`
        )
        .all() as Array<{ title: string; room_name: string; organiser_name: string }>;

      expect(joinedBookings).toEqual([
        {
          title: 'WAL Snapshot Verification',
          room_name: 'Atlas',
          organiser_name: 'Ananya Sharma',
        },
      ]);
    } finally {
      exportedDb.close();
    }

    // Verify original live database still has real bcrypt password hashes untouched
    const liveUser = db
      .prepare('SELECT password_hash FROM users WHERE id = 1')
      .get() as { password_hash: string };
    expect(liveUser.password_hash).toMatch(/^\$2[aby]\$/);
  });
});
