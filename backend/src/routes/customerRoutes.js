const express = require('express');
const customerController = require('../controllers/customerController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  customerSchema,
  creditPaymentSchema,
  loyaltyAdjustSchema,
} = require('../validators/customerValidator');

const router = express.Router();

router.use(authenticate);

// Credit & Loyalty routes
router.get('/credit/dashboard', authorize('credit.manage', 'customers.view'), customerController.getCreditDashboard);
router.post('/credit/payments', authorize('credit.manage'), validate(creditPaymentSchema), customerController.recordCreditPayment);
router.get('/loyalty/overview', authorize('loyalty.manage', 'customers.view'), customerController.getLoyaltyOverview);
router.post('/loyalty/adjust', authorize('loyalty.manage'), validate(loyaltyAdjustSchema), customerController.adjustLoyalty);

// Customer CRUD
router.get('/', authorize('customers.view', 'pos.access'), customerController.listCustomers);
router.get('/:id', authorize('customers.view', 'pos.access'), customerController.getCustomer);
router.post('/', authorize('customers.write'), validate(customerSchema), customerController.createCustomer);
router.put('/:id', authorize('customers.write'), validate(customerSchema.partial()), customerController.updateCustomer);

module.exports = router;
