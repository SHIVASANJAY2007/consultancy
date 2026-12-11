const express = require('express');
const { z } = require('zod');
const employeeController = require('../controllers/employeeController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');

const createEmpSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(20).optional().nullable(),
  password: z.string().min(6),
  roleId: z.coerce.number().int().positive(),
  designation: z.string().max(100).optional(),
  department: z.string().max(100).optional(),
  salary: z.coerce.number().min(0).optional().nullable(),
});

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('employees.view'), employeeController.listEmployees);
router.post('/', authorize('employees.manage'), validate(createEmpSchema), employeeController.createEmployee);
router.put('/:id', authorize('employees.manage'), employeeController.updateEmployee);
router.get('/roles/all', authorize('employees.view', 'settings.manage'), employeeController.listRoles);
router.put('/roles/:roleId/permissions', authorize('settings.manage', 'employees.manage'), employeeController.updateRolePermissions);
router.get('/audit-logs', authorize('employees.view', 'settings.manage'), employeeController.listAuditLogs);

module.exports = router;
