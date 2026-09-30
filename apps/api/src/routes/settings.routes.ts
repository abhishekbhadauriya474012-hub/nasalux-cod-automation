import { Router } from 'express';
import { settingsController } from '../controllers/settings.controller.js';

const router = Router();

router.get('/settings', (req, res, next) => settingsController.getSettings(req, res, next));
router.get('/settings/meta-template', (req, res) => settingsController.checkMetaTemplate(req, res));
router.post('/settings/test-whatsapp', (req, res) => settingsController.testMetaWhatsApp(req, res));
router.post('/settings/register-phone', (req, res) => settingsController.registerPhoneNumber(req, res));

export default router;
