import dotenv from 'dotenv';
import { createApp } from './app.js';
import { closeDatabase, getDatabase } from './db/database.js';

dotenv.config();

const port = Number(process.env.PORT) || 4000;

// Verify SQLite database opens cleanly on startup
getDatabase();

const app = createApp(getDatabase);

const server = app.listen(port, () => {
  console.log(`RoomBook API server listening on http://localhost:${port}`);
});

function shutdown() {
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
