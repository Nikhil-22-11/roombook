import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type Database from 'better-sqlite3';
import { openDatabase, resolveDbPath } from './database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function initializeSchema(db: Database.Database): Promise<void> {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf-8');
  db.exec(sql);
}

async function run() {
  const dbPath = resolveDbPath();
  const db = openDatabase(dbPath);
  try {
    await initializeSchema(db);
    console.log(`SQLite schema initialized at ${dbPath}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Database initialization failed:', message);
    process.exitCode = 1;
  } finally {
    db.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  run();
}
