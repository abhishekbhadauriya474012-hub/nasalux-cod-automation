import { Request, Response, NextFunction } from 'express';
import { orderService } from '../services/order.service.js';

export class OrderController {
  async listOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status, isCOD, search, limit, offset } = req.query;
      const parsedIsCOD = isCOD !== undefined ? isCOD === 'true' : undefined;

      const result = await orderService.listOrders({
        status: status as string,
        isCOD: parsedIsCOD,
        search: search as string,
        limit: limit ? parseInt(limit as string, 10) : 50,
        offset: offset ? parseInt(offset as string, 10) : 0,
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async getOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const order = await orderService.getOrderById(id);

      if (!order) {
        res.status(404).json({ error: `Order not found with id: ${id}` });
        return;
      }

      res.json(order);
    } catch (error) {
      next(error);
    }
  }

  async createTestOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const order = await orderService.createTestOrder(req.body);
      res.status(201).json({
        message: 'Order created successfully.',
        order,
      });
    } catch (error) {
      next(error);
    }
  }

  async confirmOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const result = await orderService.confirmOrder(id);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async cancelOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const result = await orderService.cancelOrder(id);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async resendConfirmation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { forceOverride } = req.body || {};
      const result = await orderService.resendConfirmation(id, Boolean(forceOverride));

      if (!result.success && result.cooldownRemainingMinutes) {
        res.status(429).json(result);
        return;
      }

      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async getOrderMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const messages = await orderService.getOrderMessages(id);
      res.json(messages);
    } catch (error) {
      next(error);
    }
  }

  async sendInboundMessage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { content } = req.body || {};
      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'Message content must be a non-empty string.' });
        return;
      }
      const result = await orderService.handleInboundMessage(id, content);
      res.json(result);
    } catch (error) {
      next(error);
    }
  }

  async getDashboardStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await orderService.getDashboardStats();
      res.json(stats);
    } catch (error) {
      next(error);
    }
  }
}

export const orderController = new OrderController();
