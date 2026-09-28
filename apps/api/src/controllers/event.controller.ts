import { Request, Response, NextFunction } from 'express';
import { orderService } from '../services/order.service.js';

export class EventController {
  async listEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { orderId, eventType, limit, offset } = req.query;

      const result = await orderService.listEvents({
        orderId: orderId as string,
        eventType: eventType as string,
        limit: limit ? parseInt(limit as string, 10) : 100,
        offset: offset ? parseInt(offset as string, 10) : 0,
      });

      res.json(result);
    } catch (error) {
      next(error);
    }
  }
}

export const eventController = new EventController();
