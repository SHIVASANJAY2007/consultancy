const express = require('express');
const analyticsController = require('../controllers/analyticsController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/dashboard', authorize('dashboard.view'), analyticsController.getDashboard);
router.get('/reports', authorize('reports.view', 'reports.financial'), analyticsController.getReports);

module.exports = router;
