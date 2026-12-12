# RoomBook — Meeting Room Booking System

A minimal, responsive full-stack meeting room booking system built with React, TypeScript, Express, and SQLite (`better-sqlite3`).

## Implemented Core Features

- **Seeded User Authentication**: Sign in with email and password (`bcryptjs` hash verification, JWT stored in an `HttpOnly`, `SameSite=Lax` cookie, session restoration via `GET /api/auth/me`, and logout).
- **Room Availability Dashboard**: 24-hour (`00:00`–`24:00`) horizontal scheduling grid in IST (`Asia/Kolkata`) with date navigation, current-time indicator, sticky room column for all six rooms, clickable future available slots, loading skeleton, error retry state, and empty-day notice.
- **Create Booking Modal**: Validated booking form with room capacity/equipment preview, live duration calculation, inline validation (15 minutes to 4 hours, future start time, valid end time), and server-side conflict handling (`409`).
- **My Bookings**: Upcoming bookings scoped to the authenticated user, sorted by start time, with desktop table / mobile stacked cards and organiser-only cancellation (`403` for other users, `404` when missing).

## Technology Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Lucide React
- **Backend**: Node.js, Express, TypeScript, Zod, `bcryptjs`, `jsonwebtoken`, `cookie-parser`
- **Database**: SQLite (`better-sqlite3`) with WAL mode and `BEGIN IMMEDIATE` transactions
- **Testing**: Vitest, Supertest

## Prerequisites & Environment Configuration

- **Node.js** (v20+ recommended) and **npm**
- **SQLite** (bundled natively via `better-sqlite3`; no external database server required)

Create a `.env` file in `roombook/` based on `.env.example`:

```env
SQLITE_DB_PATH=./roombook.db
JWT_SECRET=replace-with-a-long-random-secret-key
PORT=4000
NODE_ENV=development
```

## Setup & Running Locally

```bash
npm install
npm run db:init
npm run seed
npm run dev
```

- `npm run db:init` creates `roombook.db` (persistent SQLite file) and applies `server/src/db/schema.sql`.
- `npm run seed` idempotently inserts the 6 rooms and 3 seeded users.
- `npm run dev` starts both the Vite frontend (`http://localhost:5173`, proxying `/api` to `http://localhost:4000`) and the Express API server.
- `npm run build` compiles both the frontend (`dist/`) and backend (`server/dist/`).

## Seeded User Credentials

All seeded accounts use the demonstration password `OfficePass2026`:

| Name | Email | Password |
| :--- | :--- | :--- |
| Ananya Sharma | `ananya.sharma@roombook.io` | `OfficePass2026` |
| Rahul Verma | `rahul.verma@roombook.io` | `OfficePass2026` |
| Priya Nair | `priya.nair@roombook.io` | `OfficePass2026` |

## REST API Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | Verify email/password and set `HttpOnly` JWT cookie (`200` / `401`) |
| `GET` | `/api/auth/me` | Required | Return authenticated user (`200` / `401`) |
| `POST` | `/api/auth/logout` | Public | Clear authentication cookie (`200`) |
| `GET` | `/api/rooms?date=YYYY-MM-DD` | Required | Return all 6 rooms and bookings intersecting the IST calendar date |
| `POST` | `/api/bookings` | Required | Create booking for authenticated user (`201` / `409` / `422`) |
| `GET` | `/api/bookings/me` | Required | Return upcoming bookings (`start_time > now`) for the user, sorted ascending |
| `DELETE` | `/api/bookings/:id` | Required | Cancel booking if organiser (`204` / `403` / `404`) |

Error responses follow a consistent format:

```json
{
  "error": {
    "code": "BOOKING_CONFLICT",
    "message": "This room is already booked during the selected time. Please choose another time slot."
  }
}
```

## Relational Database Schema

Three tables in `server/src/db/schema.sql` with `PRAGMA foreign_keys = ON`:

- **`users`**: `id` (PK), `name`, `email` (UNIQUE), `password_hash`, `created_at` (Unix ms)
- **`rooms`**: `id` (PK), `name` (UNIQUE), `capacity` (`CHECK (capacity > 0)`), `equipment` (JSON text array)
- **`bookings`**: `id` (PK), `room_id` (FK -> `rooms.id`), `organiser_id` (FK -> `users.id`), `title` (`CHECK (length(trim(title)) > 0)`), `start_time` (UTC Unix ms), `end_time` (UTC Unix ms), `created_at`, plus `CHECK (end_time > start_time)`, `CHECK (end_time - start_time >= 900000)` (15 mins), and `CHECK (end_time - start_time <= 14400000)` (4 hours). Indexed on `(room_id, start_time, end_time)` and `(organiser_id, start_time)`.

## Office Timezone

All office scheduling uses **`Asia/Kolkata` (IST, UTC+05:30)**:
- Booking form inputs are interpreted in IST and sent as ISO-8601 timestamps with `+05:30`.
- SQLite stores `start_time` and `end_time` as UTC Unix timestamps in milliseconds.
- Availability queries (`GET /api/rooms?date=YYYY-MM-DD`) compute exact IST day boundaries `[00:00+05:30, +24h)` and return any booking where `start_time < dayEndMs AND end_time > dayStartMs`, supporting midnight-crossing bookings.
- All UI dates and times render in `Asia/Kolkata` regardless of browser timezone.

## Concurrency-Safe Double-Booking Prevention

Double-booking prevention uses SQLite **WAL mode** (`PRAGMA journal_mode = WAL`), a 5-second **`busy_timeout`**, and **`better-sqlite3` immediate transactions (`BEGIN IMMEDIATE`)**:
1. Calling `tx.immediate()` acquires SQLite's reserved write lock *before* any read inside the transaction.
2. While holding the write lock, the server verifies the room exists and checks for overlapping bookings on the same room using half-open intervals:
   `existing.start_time < requested.end_time AND existing.end_time > requested.start_time`
3. Back-to-back bookings (`10:00–11:00` and `11:00–12:00`) and simultaneous bookings for different rooms are allowed.
4. If an overlap exists, the transaction aborts and returns `HTTP 409` (`BOOKING_CONFLICT`). If unresolved SQLite lock contention occurs (`SQLITE_BUSY`), the API returns `HTTP 503`.

## Automated Tests

Tests live in `server/tests/roombook.test.ts` and run against an isolated temporary SQLite database file in the OS temp directory (development `roombook.db` is never touched):

```bash
npm test
```

**Executed Test Results (`vitest run`):**
- `server/tests/roombook.test.ts`: **7/7 tests passed** (`1940ms`), covering valid/invalid login, unauthenticated `401` guards, 6-room listing, partial/identical/contained/containing overlap `409` rejections, back-to-back and multi-room `201` bookings, 15m/4h boundary validation, past/invalid-end `422` rejections, user-scoped `GET /api/bookings/me`, organiser-only `DELETE` (`204`/`403`/`404`), and multi-connection concurrent `BEGIN IMMEDIATE` conflict protection via `Promise.all` and `node:worker_threads`.

## Technical Decisions & Reasoning

- **"Upcoming" definition in `GET /api/bookings/me`**: Defined as bookings that have not yet started (`start_time > Date.now()`), keeping the list focused on future meetings.
- **UTC Unix ms storage**: Storing `INTEGER` milliseconds avoids string-sorting timezone ambiguities while supporting exact half-open interval math and `CHECK` constraints (`900000`–`14400000` ms).

## Known Limitations & Excluded Stretch Goals

- **Known limitations**: Single-node SQLite concurrency relies on `BEGIN IMMEDIATE` serialization; no real-time WebSocket push (availability refreshes on navigation, booking creation, and cancellation).
- **Intentionally excluded**: User registration, password recovery, OAuth, admin/room management, recurring bookings, room filters, email notifications, analytics, payments, dark mode, and booking editing.

## Deployment on Railway

RoomBook runs as a single Node.js service on Railway: Express serves both `/api/*` endpoints and the compiled Vite React frontend (`dist/`), backed by a persistent SQLite database on a Railway Volume.

### 1. Service & Volume Setup
1. Create a new Railway project from your GitHub repository.
2. Attach a **Volume** to the service mounted at `/data`.
3. Railway automatically injects `PORT`; Express listens on `0.0.0.0:$PORT`.

### 2. Required Environment Variables
Configure these variables in the Railway service settings:

| Variable | Value | Notes |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables static `dist/` serving, `trust proxy`, and `Secure` cookies |
| `SQLITE_DB_PATH` | `/data/roombook.db` | Persists SQLite data on the Railway Volume |
| `JWT_SECRET` | `<long-random-secret>` | Required in production; generate a strong random string |

### 3. Build & Start Commands
- **Install Command**: `npm install`
- **Build Command**: `npm run build`
- **Start Command**: `npm start`

On startup, `node server/dist/index.js` automatically creates `/data` if needed, initializes the SQLite schema (`CREATE TABLE IF NOT EXISTS`), and idempotently seeds the 6 rooms and 3 users without overwriting existing bookings. Health checks can target `GET /api/health`.

## Diagnostic SQLite Database Export (Optional)

For hosted environments without shell access (such as Render Free), you can enable an optional, read-only diagnostic export endpoint at `GET /api/internal/database/export`:

1. Set `DATABASE_EXPORT_KEY` to a separate, high-entropy secret in your host environment variables. When `DATABASE_EXPORT_KEY` is unset, the endpoint is completely disabled (`404`).
2. Download a consistent, sanitised SQLite snapshot (with `users.password_hash` replaced by `[REDACTED]`) using PowerShell:

```powershell
$ExportKey = Read-Host "Enter DATABASE_EXPORT_KEY" -AsSecureString
$PlainKey = [System.Net.NetworkCredential]::new("", $ExportKey).Password
Invoke-WebRequest `
  -Uri "https://<your-app-domain>/api/internal/database/export" `
  -Headers @{ Authorization = "Bearer $PlainKey" } `
  -OutFile "roombook-export.db"
```

Never commit `DATABASE_EXPORT_KEY` or downloaded `roombook-export.db` files to Git.

## Development Time

- **Actual development time**: _To be completed by developer_
