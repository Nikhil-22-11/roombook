import express from 'express';
import cookieParser from 'cookie-parser';
import type Database from 'better-sqlite3';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/auth.js';
import { createRoomsRouter } from './routes/rooms.js';
import { createBookingsRouter } from './routes/bookings.js';

export function createApp(getDb: () => Database.Database) {
  const app = express();

  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(getDb));
  app.use('/api/rooms', createRoomsRouter(getDb));
  app.use('/api/bookings', createBookingsRouter(getDb));

  app.use(errorHandler);

  return app;
}
