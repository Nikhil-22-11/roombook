import { Router } from 'express';
import type Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import {
  AUTH_COOKIE_NAME,
  createAuthMiddleware,
  signAuthToken,
} from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
}

export function createAuthRouter(getDb: () => Database.Database): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(getDb);

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.parse(req.body);
      const email = parsed.email.toLowerCase();

      const db = getDb();
      const userRow = db
        .prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?')
        .get(email) as UserRow | undefined;

      if (!userRow) {
        throw new AppError(
          401,
          'INVALID_CREDENTIALS',
          'Invalid email or password. Please check your credentials and try again.'
        );
      }

      const passwordMatches = await bcrypt.compare(parsed.password, userRow.password_hash);
      if (!passwordMatches) {
        throw new AppError(
          401,
          'INVALID_CREDENTIALS',
          'Invalid email or password. Please check your credentials and try again.'
        );
      }

      const user = {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
      };

      const token = signAuthToken(user);
      const isProd = process.env.NODE_ENV === 'production';

      res.cookie(AUTH_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isProd,
        maxAge: 8 * 60 * 60 * 1000,
        path: '/',
      });

      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  router.post('/logout', (_req, res) => {
    const isProd = process.env.NODE_ENV === 'production';
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProd,
      path: '/',
    });
    res.status(200).json({ ok: true });
  });

  return router;
}
