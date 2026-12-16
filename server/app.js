import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { getDatabaseHealth } from './config/database.js';
import { getSanitizedAiHealth } from './services/ai/aiExtractor.js';
import { sanitizeBody } from './middleware/validation.middleware.js';
import { apiRateLimiter } from './middleware/rateLimit.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import listingRoutes from './routes/listing.routes.js';
import claimRoutes from './routes/claim.routes.js';
import aiRoutes from './routes/ai.routes.js';
import rescueiqRoutes from './routes/rescueiq.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import eventsRoutes from './routes/events.routes.js';
import extensionRoutes from './routes/extension.routes.js';
import uploadRoutes from './routes/upload.routes.js';
import deliveryRoutes from './routes/delivery.routes.js';
import orderRoutes from './routes/order.routes.js';
import { LOCAL_UPLOADS_DIR } from './services/upload.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );

  const allowedOrigins = env.clientUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || env.nodeEnv !== 'production') {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '256kb' }));
  app.use(sanitizeBody);
  app.use('/api', apiRateLimiter);

  app.get('/api/health', (_req, res) => {
    const db = getDatabaseHealth();
    const ai = getSanitizedAiHealth();
    res.json({
      status: db.state === 'connected' ? 'ok' : 'degraded',
      service: 'SecondServe API',
      database: db,
      ai: {
        provider: ai.active_provider,
        groq_configured: ai.groq_configured,
        groq_model: ai.groq_model,
        gemini_enabled: ai.gemini_enabled,
        gemini_configured: ai.gemini_configured,
        offline_fallback_ready: ai.offline_fallback_ready,
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/listings', listingRoutes);
  app.use('/api/claims', claimRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/rescueiq', rescueiqRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/events', eventsRoutes);
  app.use('/api/extensions', extensionRoutes);
  app.use('/api/uploads', uploadRoutes);
  app.use('/api/delivery', deliveryRoutes);
  app.use('/api/deliveries', deliveryRoutes);
  app.use('/api/orders', orderRoutes);

  app.use(
    '/uploads',
    express.static(LOCAL_UPLOADS_DIR, {
      maxAge: '7d',
      setHeaders(res) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  app.use('/api', notFoundHandler);

  const distPath = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get(/^(?!\/(?:api|uploads|socket\.io)).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
