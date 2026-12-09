const express = require('express');
const settingsService = require('../services/settingsService');
const { seedDatabase } = require('../prisma/seedData');
const { authenticate, authorize } = require('../middleware/auth');
const { sendSuccess } = require('../utils/apiResponse');

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const data = await settingsService.getSettings();
    return sendSuccess(res, data, 'Settings retrieved');
  } catch (err) {
    return next(err);
  }
});

router.put('/', authorize('settings.manage'), async (req, res, next) => {
  try {
    const data = await settingsService.updateSettings(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Settings updated');
  } catch (err) {
    return next(err);
  }
});

router.get('/search', async (req, res, next) => {
  try {
    const data = await settingsService.globalSearch(req.query.q);
    return sendSuccess(res, data, 'Search results');
  } catch (err) {
    return next(err);
  }
});

router.get('/backup', authorize('settings.manage'), async (req, res, next) => {
  try {
    const backup = await settingsService.exportBackupJson();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="smartmart-backup-${Date.now()}.json"`);
    return res.status(200).send(JSON.stringify(backup, null, 2));
  } catch (err) {
    return next(err);
  }
});

router.post('/restore', authorize('settings.manage'), async (req, res, next) => {
  try {
    const result = await settingsService.restoreSettingsFromBackup(req.body, req.user.id, req.ip);
    return sendSuccess(res, result, 'Settings restored from backup');
  } catch (err) {
    return next(err);
  }
});

router.post('/reset-demo', authorize('settings.manage'), async (req, res, next) => {
  try {
    const result = await seedDatabase({ resetDemoOnly: true, actorUserId: req.user.id });
    return sendSuccess(res, result, 'Demo data reset and re-seeded successfully');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
