import type Database from 'better-sqlite3';
import { AppError } from '../middleware/errorHandler.js';

export const MIN_DURATION_MS = 15 * 60 * 1000;
export const MAX_DURATION_MS = 4 * 60 * 60 * 1000;

export interface RoomDto {
  id: number;
  name: string;
  capacity: number;
  equipment: string[];
}

export interface BookingDto {
  id: number;
  roomId: number;
  roomName: string;
  organiserId: number;
  organiserName: string;
  title: string;
  startTime: number;
  endTime: number;
  createdAt: number;
}

interface RoomRow {
  id: number;
  name: string;
  capacity: number;
  equipment: string;
}

interface BookingRow {
  id: number;
  room_id: number;
  room_name: string;
  organiser_id: number;
  organiser_name: string;
  title: string;
  start_time: number;
  end_time: number;
  created_at: number;
}

function mapBookingRow(row: BookingRow): BookingDto {
  return {
    id: row.id,
    roomId: row.room_id,
    roomName: row.room_name,
    organiserId: row.organiser_id,
    organiserName: row.organiser_name,
    title: row.title,
    startTime: row.start_time,
    endTime: row.end_time,
    createdAt: row.created_at,
  };
}

/**
 * Computes UTC millisecond boundaries [startMs, endMs) for a YYYY-MM-DD date in IST (Asia/Kolkata, UTC+05:30).
 */
export function getIstDayBoundsMs(dateStr: string): { startMs: number; endMs: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new AppError(400, 'INVALID_DATE', 'Date must be in YYYY-MM-DD format.');
  }

  const startMs = Date.parse(`${dateStr}T00:00:00.000+05:30`);
  if (Number.isNaN(startMs)) {
    throw new AppError(400, 'INVALID_DATE', 'Invalid calendar date.');
  }

  // Verify calendar rollover did not happen (e.g., 2026-02-31)
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  if (formatter.format(new Date(startMs)) !== dateStr) {
    throw new AppError(400, 'INVALID_DATE', 'Invalid calendar date.');
  }

  return {
    startMs,
    endMs: startMs + 24 * 60 * 60 * 1000,
  };
}

export function getRoomsWithBookingsByDate(
  db: Database.Database,
  dateStr: string
): { date: string; rooms: RoomDto[]; bookings: BookingDto[] } {
  const { startMs, endMs } = getIstDayBoundsMs(dateStr);

  const roomRows = db
    .prepare('SELECT id, name, capacity, equipment FROM rooms ORDER BY id ASC')
    .all() as RoomRow[];

  const rooms: RoomDto[] = roomRows.map((r) => ({
    id: r.id,
    name: r.name,
    capacity: r.capacity,
    equipment: JSON.parse(r.equipment) as string[],
  }));

  const bookingRows = db
    .prepare(
      `SELECT
        b.id,
        b.room_id,
        r.name AS room_name,
        b.organiser_id,
        u.name AS organiser_name,
        b.title,
        b.start_time,
        b.end_time,
        b.created_at
      FROM bookings b
      INNER JOIN rooms r ON r.id = b.room_id
      INNER JOIN users u ON u.id = b.organiser_id
      WHERE b.start_time < ? AND b.end_time > ?
      ORDER BY b.start_time ASC`
    )
    .all(endMs, startMs) as BookingRow[];

  return {
    date: dateStr,
    rooms,
    bookings: bookingRows.map(mapBookingRow),
  };
}

export interface CreateBookingInput {
  roomId: number;
  title: string;
  startTime: string | number;
  endTime: string | number;
}

function parseTimestampMs(value: string | number, fieldName: string): number {
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ms)) {
    throw new AppError(422, 'VALIDATION_ERROR', `${fieldName} must be a valid timestamp.`);
  }
  return Math.trunc(ms);
}

export function createBooking(
  db: Database.Database,
  organiserId: number,
  input: CreateBookingInput
): BookingDto {
  const title = input.title.trim();
  if (!title) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Meeting title is required.');
  }

  if (!Number.isInteger(input.roomId) || input.roomId <= 0) {
    throw new AppError(422, 'VALIDATION_ERROR', 'A valid meeting room is required.');
  }

  const startMs = parseTimestampMs(input.startTime, 'Start time');
  const endMs = parseTimestampMs(input.endTime, 'End time');

  const nowMs = Date.now();
  if (startMs <= nowMs) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Start time cannot be in the past.');
  }

  if (endMs <= startMs) {
    throw new AppError(422, 'VALIDATION_ERROR', 'End time must be later than start time.');
  }

  const durationMs = endMs - startMs;
  if (durationMs < MIN_DURATION_MS) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'Booking duration must be at least 15 minutes.'
    );
  }
  if (durationMs > MAX_DURATION_MS) {
    throw new AppError(
      422,
      'VALIDATION_ERROR',
      'Booking duration cannot exceed 4 hours.'
    );
  }

  const insertInImmediateTx = db.transaction((): number => {
    const room = db
      .prepare('SELECT id FROM rooms WHERE id = ?')
      .get(input.roomId) as { id: number } | undefined;

    if (!room) {
      throw new AppError(404, 'ROOM_NOT_FOUND', 'Selected meeting room does not exist.');
    }

    const conflict = db
      .prepare(
        `SELECT id
         FROM bookings
         WHERE room_id = ?
           AND start_time < ?
           AND end_time > ?
         LIMIT 1`
      )
      .get(input.roomId, endMs, startMs) as { id: number } | undefined;

    if (conflict) {
      throw new AppError(
        409,
        'BOOKING_CONFLICT',
        'This room is already booked during the selected time. Please choose another time slot.'
      );
    }

    const result = db
      .prepare(
        `INSERT INTO bookings (room_id, organiser_id, title, start_time, end_time)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(input.roomId, organiserId, title, startMs, endMs);

    return Number(result.lastInsertRowid);
  });

  const bookingId = insertInImmediateTx.immediate();

  const created = db
    .prepare(
      `SELECT
        b.id,
        b.room_id,
        r.name AS room_name,
        b.organiser_id,
        u.name AS organiser_name,
        b.title,
        b.start_time,
        b.end_time,
        b.created_at
      FROM bookings b
      INNER JOIN rooms r ON r.id = b.room_id
      INNER JOIN users u ON u.id = b.organiser_id
      WHERE b.id = ?`
    )
    .get(bookingId) as BookingRow;

  return mapBookingRow(created);
}

/**
 * Returns upcoming bookings for the authenticated user, defined as bookings
 * that have not yet started (start_time > now), sorted by start_time ascending.
 */
export function getUpcomingBookingsForUser(
  db: Database.Database,
  userId: number
): BookingDto[] {
  const nowMs = Date.now();
  const rows = db
    .prepare(
      `SELECT
        b.id,
        b.room_id,
        r.name AS room_name,
        b.organiser_id,
        u.name AS organiser_name,
        b.title,
        b.start_time,
        b.end_time,
        b.created_at
      FROM bookings b
      INNER JOIN rooms r ON r.id = b.room_id
      INNER JOIN users u ON u.id = b.organiser_id
      WHERE b.organiser_id = ? AND b.start_time > ?
      ORDER BY b.start_time ASC`
    )
    .all(userId, nowMs) as BookingRow[];

  return rows.map(mapBookingRow);
}

export function cancelBooking(
  db: Database.Database,
  bookingId: number,
  userId: number
): void {
  const row = db
    .prepare('SELECT id, organiser_id FROM bookings WHERE id = ?')
    .get(bookingId) as { id: number; organiser_id: number } | undefined;

  if (!row) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Booking not found.');
  }

  if (row.organiser_id !== userId) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Only the organiser of a booking can cancel it.'
    );
  }

  db.prepare('DELETE FROM bookings WHERE id = ?').run(bookingId);
}
