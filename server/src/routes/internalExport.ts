import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { Router } from 'express';
import { AppError } from '../middleware/errorHandler.js';

function constantTimeEquals(provided: string, expected: string): boolean {
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

export function createInternalExportRouter(getDb: () => Database.Database): Router {
  const router = Router();
  let exportInProgress = false;

  router.get('/database/export', async (req, res, next) => {
    const configuredKey = process.env.DATABASE_EXPORT_KEY?.trim();
    if (!configuredKey) {
      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'API endpoint not found.',
        },
      });
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError(401, 'UNAUTHORIZED', 'Valid export authorization is required.'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || !constantTimeEquals(token, configuredKey)) {
      next(new AppError(401, 'UNAUTHORIZED', 'Valid export authorization is required.'));
      return;
    }

    if (exportInProgress) {
      next(
        new AppError(
          429,
          'EXPORT_IN_PROGRESS',
          'A database export is already in progress. Please try again shortly.'
        )
      );
      return;
    }

    exportInProgress = true;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'roombook-export-'));
    const snapshotPath = path.join(tempDir, 'roombook-export.db');
    let cleanedUp = false;

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      exportInProgress = false;
      fs.rmSync(tempDir, { recursive: true, force: true });
    };

    try {
      const liveDb = getDb();
      await liveDb.backup(snapshotPath);

      const snapshotDb = new Database(snapshotPath);
      try {
        // Redact authentication secrets in the snapshot without modifying the live database
        snapshotDb.prepare("UPDATE users SET password_hash = '[REDACTED]'").run();
        snapshotDb.pragma('journal_mode = DELETE');
      } finally {
        snapshotDb.close();
      }

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="roombook-export.db"');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');

      res.on('close', cleanup);
      res.sendFile(snapshotPath, (err) => {
        cleanup();
        if (err && !res.headersSent) {
          next(err);
        }
      });
    } catch (err) {
      cleanup();
      next(err);
    }
  });

  return router;
}
