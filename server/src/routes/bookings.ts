import { Router } from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { createAuthMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  cancelBooking,
  createBooking,
  getUpcomingBookingsForUser,
} from '../services/bookingService.js';

const createBookingSchema = z.object({
  roomId: z.coerce.number().int().positive('Please select a valid meeting room.'),
  title: z.string().trim().min(1, 'Meeting title is required.'),
  startTime: z.union([z.string().min(1), z.number()]),
  endTime: z.union([z.string().min(1), z.number()]),
});

export function createBookingsRouter(getDb: () => Database.Database): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(getDb);

  router.get('/me', requireAuth, (req, res, next) => {
    try {
      const bookings = getUpcomingBookingsForUser(getDb(), req.user!.id);
      res.status(200).json({ bookings });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAuth, (req, res, next) => {
    try {
      const parsed = createBookingSchema.parse(req.body);
      const booking = createBooking(getDb(), req.user!.id, parsed);
      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', requireAuth, (req, res, next) => {
    try {
      const bookingId = Number(req.params.id);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        throw new AppError(400, 'INVALID_BOOKING_ID', 'Invalid booking ID.');
      }
      cancelBooking(getDb(), bookingId, req.user!.id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}
