import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import Database from 'better-sqlite3';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db/database.js';
import { initializeSchema } from '../src/db/init.js';
import { seedDatabase } from '../src/db/seed.js';

const TEMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'roombook-test-'));
const TEST_DB_PATH = path.join(TEMP_DIR, 'roombook-test.db');

let db: Database.Database;
let app: ReturnType<typeof createApp>;

function futureIso(offsetMinutesFromNow: number): string {
  return new Date(Date.now() + offsetMinutesFromNow * 60_000).toISOString();
}

function getIstDateString(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

async function loginAs(email: string, password = 'OfficePass2026'): Promise<string[]> {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  expect(res.status).toBe(200);
  const cookies = res.headers['set-cookie'];
  expect(cookies).toBeDefined();
  return Array.isArray(cookies) ? cookies : [cookies];
}

beforeAll(async () => {
  db = openDatabase(TEST_DB_PATH);
  await initializeSchema(db);
  await seedDatabase(db);
  app = createApp(() => db);
});

beforeEach(() => {
  db.prepare('DELETE FROM bookings').run();
});

afterAll(() => {
  db.close();
  fs.rmSync(TEMP_DIR, { recursive: true, force: true });
});

describe('RoomBook API & SQLite Concurrency Tests', () => {
  it('allows valid login with seeded user and rejects invalid credentials', async () => {
    const validRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ananya.sharma@roombook.io', password: 'OfficePass2026' });

    expect(validRes.status).toBe(200);
    expect(validRes.body.user).toMatchObject({
      name: 'Ananya Sharma',
      email: 'ananya.sharma@roombook.io',
    });
    expect(validRes.body.user.password_hash).toBeUndefined();
    expect(validRes.headers['set-cookie']?.[0]).toContain('HttpOnly');

    const invalidRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ananya.sharma@roombook.io', password: 'WrongPassword' });

    expect(invalidRes.status).toBe(401);
    expect(invalidRes.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects unauthenticated requests across protected endpoints', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/rooms')).status).toBe(401);
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
    expect(
      (
        await request(app).post('/api/bookings').send({
          roomId: 1,
          title: 'Test',
          startTime: futureIso(60),
          endTime: futureIso(120),
        })
      ).status
    ).toBe(401);
    expect((await request(app).delete('/api/bookings/1')).status).toBe(401);
  });

  it('returns all six rooms even when no bookings exist', async () => {
    const cookie = await loginAs('ananya.sharma@roombook.io');
    const dateStr = getIstDateString(Date.now() + 24 * 60 * 60_000);
    const res = await request(app).get(`/api/rooms?date=${dateStr}`).set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.body.rooms).toHaveLength(6);
    expect(res.body.rooms.map((r: { name: string }) => r.name)).toEqual([
      'Atlas',
      'Nova',
      'Orion',
      'Horizon',
      'Summit',
      'Zenith',
    ]);
    expect(res.body.bookings).toEqual([]);
  });

  it('creates a booking and enforces all overlap and interval rules', async () => {
    const cookie = await loginAs('ananya.sharma@roombook.io');

    // Base booking: +120m to +180m (1 hour)
    const startBase = futureIso(120);
    const endBase = futureIso(180);
    const createRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Architecture Sync',
        startTime: startBase,
        endTime: endBase,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.booking.title).toBe('Architecture Sync');

    // Partial overlap (+150m to +210m) -> 409
    const partialRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Partial Overlap',
        startTime: futureIso(150),
        endTime: futureIso(210),
      });
    expect(partialRes.status).toBe(409);
    expect(partialRes.body.error.code).toBe('BOOKING_CONFLICT');

    // Identical interval -> 409
    const identicalRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Identical',
        startTime: startBase,
        endTime: endBase,
      });
    expect(identicalRes.status).toBe(409);

    // Fully contained interval (+130m to +170m) -> 409
    const containedRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Contained',
        startTime: futureIso(130),
        endTime: futureIso(170),
      });
    expect(containedRes.status).toBe(409);

    // Fully containing interval (+100m to +200m) -> 409
    const containingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Containing',
        startTime: futureIso(100),
        endTime: futureIso(200),
      });
    expect(containingRes.status).toBe(409);

    // Back-to-back booking (+180m to +240m) -> 201
    const backToBackRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Back to Back',
        startTime: endBase,
        endTime: futureIso(240),
      });
    expect(backToBackRes.status).toBe(201);

    // Different room simultaneously -> 201
    const otherRoomRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 2,
        title: 'Simultaneous Other Room',
        startTime: startBase,
        endTime: endBase,
      });
    expect(otherRoomRes.status).toBe(201);
  });

  it('validates booking duration boundaries, past start times, and invalid end times', async () => {
    const cookie = await loginAs('ananya.sharma@roombook.io');

    // Shorter than 15 minutes (10 mins) -> 422
    const shortRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Too Short',
        startTime: futureIso(60),
        endTime: futureIso(70),
      });
    expect(shortRes.status).toBe(422);

    // Longer than 4 hours (241 mins) -> 422
    const longRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 1,
        title: 'Too Long',
        startTime: futureIso(60),
        endTime: futureIso(301),
      });
    expect(longRes.status).toBe(422);

    // Exactly 15 minutes -> 201
    const exact15Res = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 3,
        title: 'Quick 15m Sync',
        startTime: futureIso(60),
        endTime: futureIso(75),
      });
    expect(exact15Res.status).toBe(201);

    // Exactly 4 hours (240 mins) -> 201
    const exact4hRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 4,
        title: '4h Workshop',
        startTime: futureIso(60),
        endTime: futureIso(300),
      });
    expect(exact4hRes.status).toBe(201);

    // Past start time -> 422
    const pastRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 5,
        title: 'In The Past',
        startTime: futureIso(-60),
        endTime: futureIso(-15),
      });
    expect(pastRes.status).toBe(422);

    // End time <= start time -> 422
    const invalidEndRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', cookie)
      .send({
        roomId: 5,
        title: 'Invalid End',
        startTime: futureIso(120),
        endTime: futureIso(90),
      });
    expect(invalidEndRes.status).toBe(422);
  });

  it('scopes My Bookings to the authenticated user and enforces organiser-only cancellation', async () => {
    const ananyaCookie = await loginAs('ananya.sharma@roombook.io');
    const rahulCookie = await loginAs('rahul.verma@roombook.io');

    const b1 = await request(app)
      .post('/api/bookings')
      .set('Cookie', ananyaCookie)
      .send({
        roomId: 1,
        title: 'Ananya Later Meeting',
        startTime: futureIso(200),
        endTime: futureIso(260),
      });
    expect(b1.status).toBe(201);

    const b2 = await request(app)
      .post('/api/bookings')
      .set('Cookie', ananyaCookie)
      .send({
        roomId: 2,
        title: 'Ananya Earlier Meeting',
        startTime: futureIso(100),
        endTime: futureIso(160),
      });
    expect(b2.status).toBe(201);

    const b3 = await request(app)
      .post('/api/bookings')
      .set('Cookie', rahulCookie)
      .send({
        roomId: 3,
        title: 'Rahul Meeting',
        startTime: futureIso(120),
        endTime: futureIso(180),
      });
    expect(b3.status).toBe(201);

    // Ananya only sees her 2 bookings, sorted by start time ascending
    const myRes = await request(app).get('/api/bookings/me').set('Cookie', ananyaCookie);
    expect(myRes.status).toBe(200);
    expect(myRes.body.bookings).toHaveLength(2);
    expect(myRes.body.bookings.map((b: { title: string }) => b.title)).toEqual([
      'Ananya Earlier Meeting',
      'Ananya Later Meeting',
    ]);

    // Rahul cannot cancel Ananya's booking -> 403
    const forbiddenRes = await request(app)
      .delete(`/api/bookings/${b1.body.booking.id}`)
      .set('Cookie', rahulCookie);
    expect(forbiddenRes.status).toBe(403);

    // Ananya can cancel her own booking -> 204
    const cancelRes = await request(app)
      .delete(`/api/bookings/${b1.body.booking.id}`)
      .set('Cookie', ananyaCookie);
    expect(cancelRes.status).toBe(204);

    // Cancelling non-existent booking -> 404
    const notFoundRes = await request(app)
      .delete(`/api/bookings/${b1.body.booking.id}`)
      .set('Cookie', ananyaCookie);
    expect(notFoundRes.status).toBe(404);
  });

  it('prevents concurrent double bookings across independent SQLite connections via BEGIN IMMEDIATE', async () => {
    const startMs = Date.now() + 300 * 60_000;
    const endMs = startMs + 60 * 60_000;

    // Also verify HTTP Promise.all against overlapping requests
    const ananyaCookie = await loginAs('ananya.sharma@roombook.io');
    const rahulCookie = await loginAs('rahul.verma@roombook.io');

    const [httpA, httpB] = await Promise.all([
      request(app).post('/api/bookings').set('Cookie', ananyaCookie).send({
        roomId: 6,
        title: 'Concurrent HTTP A',
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
      }),
      request(app).post('/api/bookings').set('Cookie', rahulCookie).send({
        roomId: 6,
        title: 'Concurrent HTTP B',
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
      }),
    ]);

    const httpStatuses = [httpA.status, httpB.status].sort();
    expect(httpStatuses).toEqual([201, 409]);

    // Now test true multi-threaded SQLite contention with two worker threads
    // opening independent connections to the same temporary WAL database file
    db.prepare('DELETE FROM bookings').run();

    const workerScript = `
      const { parentPort, workerData } = require('node:worker_threads');
      const Database = require('better-sqlite3');
      const db = new Database(workerData.dbPath, { timeout: 5000 });
      db.pragma('journal_mode = WAL');
      db.pragma('foreign_keys = ON');
      db.pragma('busy_timeout = 5000');
      const tx = db.transaction(() => {
        const conflict = db.prepare(
          'SELECT id FROM bookings WHERE room_id = ? AND start_time < ? AND end_time > ? LIMIT 1'
        ).get(workerData.roomId, workerData.endMs, workerData.startMs);
        if (conflict) return 'CONFLICT';
        db.prepare(
          'INSERT INTO bookings (room_id, organiser_id, title, start_time, end_time) VALUES (?, ?, ?, ?, ?)'
        ).run(workerData.roomId, workerData.organiserId, workerData.title, workerData.startMs, workerData.endMs);
        return 'CREATED';
      });
      try {
        parentPort.postMessage(tx.immediate());
      } catch (err) {
        parentPort.postMessage('ERROR:' + err.message);
      } finally {
        db.close();
      }
    `;

    const runWorker = (organiserId: number, title: string) =>
      new Promise<string>((resolve, reject) => {
        const w = new Worker(workerScript, {
          eval: true,
          workerData: {
            dbPath: TEST_DB_PATH,
            roomId: 6,
            organiserId,
            title,
            startMs,
            endMs,
          },
        });
        w.on('message', resolve);
        w.on('error', reject);
      });

    const results = await Promise.all([
      runWorker(1, 'Worker A'),
      runWorker(2, 'Worker B'),
    ]);

    expect(results.sort()).toEqual(['CONFLICT', 'CREATED']);

    const countRow = db
      .prepare('SELECT COUNT(*) AS count FROM bookings WHERE room_id = 6')
      .get() as { count: number };
    expect(countRow.count).toBe(1);
  });
});
