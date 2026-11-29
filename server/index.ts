import app from './app';
import { backendDb } from './db';

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  console.log(`[EcoLoop Backend API] Listening on http://localhost:${PORT} (DB: ${backendDb.storageMode})`);
});

function shutdown(signal: string) {
  console.log(`[EcoLoop Backend API] Received ${signal}, closing cleanly...`);
  server.close(() => {
    backendDb.close();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
