import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import type Database from 'better-sqlite3';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/auth.js';
import { createRoomsRouter } from './routes/rooms.js';
import { createBookingsRouter } from './routes/bookings.js';
import { createInternalExportRouter } from './routes/internalExport.js';

export function createApp(getDb: () => Database.Database) {
  const app = express();

  if (process.env.NODE_ENV === 'production') {
    // Trust Railway's reverse proxy so Secure cookies and protocol detection work behind HTTPS
    app.set('trust proxy', 1);
  }

  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(getDb));
  app.use('/api/rooms', createRoomsRouter(getDb));
  app.use('/api/bookings', createBookingsRouter(getDb));
  app.use('/api/internal', createInternalExportRouter(getDb));

  // Ensure unknown /api/* endpoints always return JSON 404 rather than HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found.',
      },
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.method === 'GET' && !req.path.startsWith('/api')) {
          res.sendFile(indexHtml);
          return;
        }
        next();
      });
    }
  }

  app.use(errorHandler);

  return app;
}
