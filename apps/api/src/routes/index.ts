import { Router } from 'express';
import orderRoutes from './order.routes.js';
import eventRoutes from './event.routes.js';
import settingsRoutes from './settings.routes.js';

const router = Router();

// Mount API subroutes under /api
router.use('/api', orderRoutes);
router.use('/api', eventRoutes);
router.use('/api', settingsRoutes);

export default router;
