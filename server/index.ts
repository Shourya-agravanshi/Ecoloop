import 'dotenv/config';
import app from './app.js';
import { backendDb } from './db.js';

const PORT = process.env.PORT || 3001;

async function start() {
  try {
    await backendDb.syncFromRemoteIfNeeded();
  } catch (err) {
    console.warn('[EcoLoop Backend API] Initial Firestore sync warning:', err);
  }

  const server = app.listen(PORT, () => {
    console.log(`[EcoLoop Backend API] Listening on http://localhost:${PORT} (DB: ${backendDb.storageMode})`);
  });

  function shutdown(signal: string) {
    console.log(`[EcoLoop Backend API] Received ${signal}, closing cleanly...`);
    server.close(async () => {
      await backendDb.flushRemote();
      backendDb.close();
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

void start();
