import { createApp } from './app.js';
import { config, assertValidConfig } from './config/index.js';
import { logger } from './utils/logger.js';
import { connectDatabase, prisma } from './db/client.js';
import { shopifyService } from './services/shopify.service.js';

async function bootstrap() {
  try {
    // 1. Validate environment configuration
    assertValidConfig(config);

    // 2. Establish database connection
    await connectDatabase();
    logger.info('Database connection established successfully.');

    // 3. Initialize Express application
    const app = createApp();
    const port = config.port;

    const server = app.listen(port, () => {
      logger.info(`=======================================================`);
      logger.info(`  Nasalux COD Order Confirmation Automation Backend`);
      logger.info(`  Server running at: http://localhost:${port}`);
      logger.info(`  Health Check:      http://localhost:${port}/health`);
      logger.info(`  Readiness Probe:   http://localhost:${port}/ready`);
      logger.info(`  Environment:       ${config.nodeEnv}`);
      logger.info(`  Mode:              ${config.demoMode ? 'DEMO / DEVELOPMENT MODE' : 'LIVE PRODUCTION'}`);
      logger.info(`  Shopify Status:    ${shopifyService.isConfigured() ? 'CONNECTED' : 'SIMULATED / UNCONFIGURED'}`);
      logger.info(`  WhatsApp Provider: MOCK_WHATSAPP (Meta Cloud API disabled)`);
      logger.info(`=======================================================`);
    });

    // 4. Graceful Shutdown Handlers
    const handleShutdown = async (signal: string) => {
      logger.info(`Received ${signal}. Shutting down server gracefully...`);
      server.close(async () => {
        logger.info('HTTP server closed.');
        try {
          await prisma.$disconnect();
          logger.info('Database connection closed.');
        } catch (dbErr: any) {
          logger.error('Error disconnecting database:', dbErr.message);
        }
        process.exit(0);
      });

      // Force shutdown after 10s if connections linger
      setTimeout(() => {
        logger.error('Forced shutdown: connections did not close within timeout window.');
        process.exit(1);
      }, 10000).unref();
    };

    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
    process.on('SIGINT', () => handleShutdown('SIGINT'));
  } catch (error: any) {
    logger.error('Failed to start Nasalux backend server:', error.message);
    process.exit(1);
  }
}

bootstrap();
