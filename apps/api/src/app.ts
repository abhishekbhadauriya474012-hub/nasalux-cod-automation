import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import apiRouter from './routes/index.js';
import webhookRouter from './routes/webhook.routes.js';
import { errorHandler } from './middleware/error.middleware.js';
import { logger } from './utils/logger.js';
import { RequestWithRawBody } from './middleware/shopify-hmac.middleware.js';

import { config } from './config/index.js';
import { checkDatabaseHealth } from './db/client.js';

export function createApp(): Express {
  const app = express();

  // Configure CORS dynamically based on environment configuration
  const corsOrigins = config.corsOrigins;
  const isWildcard = corsOrigins.includes('*') || corsOrigins.length === 0;

  app.use(
    cors({
      origin: isWildcard
        ? '*'
        : (origin, callback) => {
            if (!origin || corsOrigins.includes(origin)) {
              callback(null, true);
            } else {
              callback(new Error(`Origin "${origin}" is not allowed by CORS`));
            }
          },
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Shopify-Hmac-SHA256',
        'X-Shopify-Topic',
        'X-Shopify-Shop-Domain',
        'X-Shopify-Order-Id',
        'Bypass-Tunnel-Reminder',
      ],
    })
  );

  // Parse JSON bodies while preserving rawBody buffer for HMAC calculation
  app.use(
    express.json({
      verify: (req: RequestWithRawBody, res: Response, buf: Buffer) => {
        req.rawBody = buf;
      },
      limit: '10mb',
    })
  );

  app.use(express.urlencoded({ extended: true }));

  // Request logger
  app.use((req, res, next) => {
    logger.debug(`Incoming ${req.method} request to ${req.originalUrl}`);
    next();
  });

  // Root endpoint info
  app.get('/', (req: Request, res: Response) => {
    res.status(200).json({
      service: 'Nasalux COD Order Confirmation Backend API',
      status: 'online',
      environment: config.nodeEnv,
      endpoints: {
        health: '/health',
        ready: '/ready',
        orders: '/api/orders',
        stats: '/api/orders/stats',
        events: '/api/events',
        settings: '/api/settings',
        testOrders: 'POST /api/test-orders',
        shopifyWebhook: 'POST /webhooks/shopify/orders-create',
        metaWebhook: 'GET/POST /webhooks/meta/whatsapp',
      },
    });
  });

  // Liveness health check endpoint
  app.get('/health', (req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'Nasalux COD Automation API',
      timestamp: new Date().toISOString(),
      environment: config.nodeEnv,
      demoMode: config.demoMode,
    });
  });

  // Readiness probe endpoint (verifies database reachability)
  app.get('/ready', async (req: Request, res: Response) => {
    const isDbConnected = await checkDatabaseHealth();
    if (!isDbConnected) {
      res.status(503).json({
        status: 'error',
        database: 'disconnected',
        error: 'Database is unreachable',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    res.status(200).json({
      status: 'ready',
      database: 'connected',
      service: 'Nasalux COD Automation API',
      timestamp: new Date().toISOString(),
    });
  });

  // Mount webhook router
  app.use('/webhooks', webhookRouter);

  // Mount API router
  app.use(apiRouter);

  // Centralized Error Handling Middleware
  app.use(errorHandler);

  return app;
}
