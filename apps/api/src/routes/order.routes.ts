import { Router } from 'express';
import { orderController } from '../controllers/order.controller.js';
import { validateBody } from '../middleware/validation.middleware.js';
import { createTestOrderSchema, resendConfirmationSchema } from '../schemas/order.schema.js';

const router = Router();

router.get('/orders', (req, res, next) => orderController.listOrders(req, res, next));
router.get('/orders/stats', (req, res, next) => orderController.getDashboardStats(req, res, next));
router.get('/orders/:id', (req, res, next) => orderController.getOrder(req, res, next));
router.get('/orders/:id/messages', (req, res, next) => orderController.getOrderMessages(req, res, next));
router.post('/orders/:id/messages', (req, res, next) => orderController.sendInboundMessage(req, res, next));

router.post('/orders/:id/confirm', (req, res, next) => orderController.confirmOrder(req, res, next));
router.post('/orders/:id/cancel', (req, res, next) => orderController.cancelOrder(req, res, next));
router.post(
  '/orders/:id/resend',
  validateBody(resendConfirmationSchema),
  (req, res, next) => orderController.resendConfirmation(req, res, next)
);

router.post(
  '/test-orders',
  validateBody(createTestOrderSchema),
  (req, res, next) => orderController.createTestOrder(req, res, next)
);

export default router;
