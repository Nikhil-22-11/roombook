import dotenv from 'dotenv';
import { createApp } from './app.js';
import { closeDatabase, getDatabase } from './db/database.js';
import { initializeSchema } from './db/init.js';
import { seedDatabase } from './db/seed.js';
import { getJwtSecret } from './middleware/auth.js';

dotenv.config();

async function startServer() {
  // Fail fast in production if JWT_SECRET is missing
  getJwtSecret();

  const port = Number(process.env.PORT) || 4000;
  const host = '0.0.0.0';

  const db = getDatabase();
  await initializeSchema(db);
  await seedDatabase(db);

  const app = createApp(getDatabase);

  const server = app.listen(port, host, () => {
    console.log(`RoomBook server listening on http://${host}:${port}`);
  });

  function shutdown() {
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start RoomBook server:', err instanceof Error ? err.message : err);
  process.exit(1);
});
