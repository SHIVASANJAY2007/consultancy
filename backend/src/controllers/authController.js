const authService = require('../services/authService');
const { sendSuccess } = require('../utils/apiResponse');

async function login(req, res, next) {
  try {
    const result = await authService.loginStaff({
      email: req.body.email,
      password: req.body.password,
      ipAddress: req.ip,
      userAgent: req.get('user-agent') || null,
    });
    return sendSuccess(res, result, 'Signed in successfully');
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return sendSuccess(res, req.user, 'Current user profile');
}

async function changePassword(req, res, next) {
  try {
    await authService.changePassword(req.user.id, {
      ...req.body,
      ipAddress: req.ip,
    });
    return sendSuccess(res, null, 'Password updated successfully');
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logoutStaff(req.user.id, req.ip);
    return sendSuccess(res, null, 'Logged out successfully');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  login,
  me,
  changePassword,
  logout,
};
