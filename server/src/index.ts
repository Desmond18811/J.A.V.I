import http from 'node:http';
import { env } from './config/env';
import { createApp } from './app';
import { connectDb, disconnectDb } from './lib/db';
import { logger } from './lib/logger';
import { startWorkers } from './workers/start';
import { initSocketServer } from './lib/socket';
import { startTelegramPolling, stopTelegramPolling } from './services/telegram.service';

export const app = createApp();
export let server: http.Server | null = null;
let stopWorkers: (() => Promise<void>) | null = null;

export async function startServer() {
  await connectDb();
  server = http.createServer(app);
  initSocketServer(server);
  server.listen(env.PORT, () => {
    logger.info(`JAVI API server listening on :http://localhost:${env.PORT} 🟢`);
  });
  // In development the API runs the queue workers itself (matching, drafting, applying), so `npm run dev`
  // is enough even with MongoDB. Set WORKERS_IN_API=false when running `dev:worker` separately.
  if (env.WORKERS_IN_API && env.NODE_ENV !== 'production') {
    startWorkers().then(
      (stop) => {
        stopWorkers = stop;
        logger.info('Workers are running inside the API process (WORKERS_IN_API=true)');
      },
      (err) => logger.warn({ err: err?.message }, 'Workers did not start (is Redis running?)'),
    );
  }
  // The bot listens in the API process only, so there is exactly one poller per token.
  startTelegramPolling().catch((err) => logger.warn({ err: err?.message }, 'Telegram bot did not start'));
  return server;
}

export async function stopServer() {
  stopTelegramPolling();
  await stopWorkers?.().catch(() => undefined);
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => (err ? reject(err) : resolve()));
    });
  }
  await disconnectDb();
}

// Auto-run if executed directly as entrypoint
if (process.env.NODE_ENV !== 'test') {
  startServer().catch((err) => {
    logger.fatal({ err }, 'API failed to start');
    process.exit(1);
  });

  const shutdown = async () => {
    logger.info('Shutting down API server...');
    await stopServer();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.once('SIGUSR2', async () => {
    logger.info('Nodemon restart signal received, releasing port...');
    await stopServer();
    process.kill(process.pid, 'SIGUSR2');
  });
}

export * from './models';
export * from './controllers';
export * from './routes';
export default app;
