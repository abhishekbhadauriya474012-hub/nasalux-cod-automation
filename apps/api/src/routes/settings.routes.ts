import { Router } from 'express';
import { settingsController } from '../controllers/settings.controller.js';

const router = Router();

router.get('/settings', (req, res, next) => settingsController.getSettings(req, res, next));

export default router;
