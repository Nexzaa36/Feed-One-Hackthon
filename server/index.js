import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { createApp } from './app.js';
import { runRescueRelayCycle, startRescueRelayScheduler } from './jobs/rescueRelay.job.js';
import { closeSocketServer, initSocketServer } from './realtime/socket.js';

export async function startServer() {
  const conn = await connectDatabase();
  console.log(`Connected to MongoDB database: ${conn.name}`);

  // Run an initial Rescue Relay & expiry sweep without seeding any fake data
  await runRescueRelayCycle();
  const relayTimer = startRescueRelayScheduler(env.rescueRelayIntervalMs);

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`SecondServe API listening on http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    clearInterval(relayTimer);
    await closeSocketServer();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return httpServer;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startServer().catch((err) => {
    console.error('Failed to start SecondServe server:', err.message);
    process.exit(1);
  });
}
