import { Router } from 'express';
import { settingsController } from '../controllers/settings.controller.js';

const router = Router();

router.get('/settings', (req, res, next) => settingsController.getSettings(req, res, next));
router.post('/settings/test-whatsapp', (req, res) => settingsController.testMetaWhatsApp(req, res));

export default router;
