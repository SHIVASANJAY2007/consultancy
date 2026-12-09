const employeeService = require('../services/employeeService');
const { sendSuccess } = require('../utils/apiResponse');

async function listEmployees(req, res, next) {
  try {
    const data = await employeeService.listEmployees();
    return sendSuccess(res, data, 'Employees retrieved');
  } catch (err) {
    return next(err);
  }
}

async function createEmployee(req, res, next) {
  try {
    const data = await employeeService.createEmployee(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Employee registered', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateEmployee(req, res, next) {
  try {
    const data = await employeeService.updateEmployee(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Employee updated');
  } catch (err) {
    return next(err);
  }
}

async function listRoles(req, res, next) {
  try {
    const data = await employeeService.listRolesAndPermissions();
    return sendSuccess(res, data, 'Roles and permissions retrieved');
  } catch (err) {
    return next(err);
  }
}

async function updateRolePermissions(req, res, next) {
  try {
    const data = await employeeService.updateRolePermissions(
      req.params.roleId,
      req.body.permissionCodes || [],
      req.user.id,
      req.ip
    );
    return sendSuccess(res, data, 'Role permissions updated');
  } catch (err) {
    return next(err);
  }
}

async function listAuditLogs(req, res, next) {
  try {
    const data = await employeeService.listAuditLogs(req.query);
    return sendSuccess(res, data, 'Audit logs retrieved');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEmployees,
  createEmployee,
  updateEmployee,
  listRoles,
  updateRolePermissions,
  listAuditLogs,
};
