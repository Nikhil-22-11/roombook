import { Router } from 'express';
import type Database from 'better-sqlite3';
import { createAuthMiddleware } from '../middleware/auth.js';
import { getRoomsWithBookingsByDate } from '../services/bookingService.js';

function getTodayInIst(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function createRoomsRouter(getDb: () => Database.Database): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(getDb);

  router.get('/', requireAuth, (req, res, next) => {
    try {
      const dateParam =
        typeof req.query.date === 'string' && req.query.date.trim()
          ? req.query.date.trim()
          : getTodayInIst();

      const data = getRoomsWithBookingsByDate(getDb(), dateParam);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
