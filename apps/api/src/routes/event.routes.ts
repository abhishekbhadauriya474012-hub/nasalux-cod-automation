import { Router } from 'express';
import { eventController } from '../controllers/event.controller.js';

const router = Router();

router.get('/events', (req, res, next) => eventController.listEvents(req, res, next));

export default router;
