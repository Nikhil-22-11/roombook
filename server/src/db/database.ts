import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';

dotenv.config();

export function resolveDbPath(customPath?: string): string {
  const configured = customPath ?? process.env.SQLITE_DB_PATH ?? './roombook.db';
  if (configured === ':memory:') {
    throw new Error('In-memory SQLite database is not permitted for the application.');
  }
  return path.resolve(process.cwd(), configured);
}

export function openDatabase(dbFilePath: string): Database.Database {
  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbFilePath, { timeout: 5000 });
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

let sharedDb: Database.Database | null = null;

export function getDatabase(): Database.Database {
  if (!sharedDb) {
    const dbPath = resolveDbPath();
    sharedDb = openDatabase(dbPath);
  }
  return sharedDb;
}

export function closeDatabase(): void {
  if (sharedDb) {
    sharedDb.close();
    sharedDb = null;
  }
}
