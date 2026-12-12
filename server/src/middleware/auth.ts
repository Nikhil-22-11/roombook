import type { NextFunction, Request, Response } from 'express';
import type Database from 'better-sqlite3';
import jwt from 'jsonwebtoken';
import { AppError } from './errorHandler.js';

export const AUTH_COOKIE_NAME = 'roombook_token';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string | number;
  email: string;
  name: string;
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production.');
  }
  return 'dev-only-roombook-secret-change-in-production';
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      name: user.name,
    },
    getJwtSecret(),
    { expiresIn: '8h' }
  );
}

export function createAuthMiddleware(getDb: () => Database.Database) {
  return function requireAuth(req: Request, _res: Response, next: NextFunction): void {
    const token = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
    if (!token) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication is required. Please sign in.'));
      return;
    }

    try {
      const decoded = jwt.verify(token, getJwtSecret()) as JwtPayload;
      const userId = Number(decoded.sub);
      if (!Number.isInteger(userId) || userId <= 0) {
        next(new AppError(401, 'INVALID_SESSION', 'Invalid session. Please sign in again.'));
        return;
      }

      const db = getDb();
      const user = db
        .prepare('SELECT id, name, email FROM users WHERE id = ?')
        .get(userId) as AuthUser | undefined;

      if (!user) {
        next(new AppError(401, 'INVALID_SESSION', 'Session user no longer exists.'));
        return;
      }

      req.user = user;
      next();
    } catch {
      next(new AppError(401, 'INVALID_SESSION', 'Your session has expired. Please sign in again.'));
    }
  };
}
