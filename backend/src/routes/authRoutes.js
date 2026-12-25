const express = require('express');
const authController = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.LOGIN_RATE_LIMIT_MAX || 15),
  message: 'Too many login attempts. Please try again later.',
});

router.post('/register', authController.register);
router.post('/login', loginRateLimiter, authController.login);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);
router.put('/profile', authenticate, authController.updateProfile);
router.put('/password', authenticate, authController.changePassword);

router.get('/users', authenticate, authorize('admin'), authController.listUsers);
router.post('/users', authenticate, authorize('admin'), authController.createUserByAdmin);
router.put('/users/:id/role', authenticate, authorize('admin'), authController.updateUserRole);
router.delete('/users/:id', authenticate, authorize('admin'), authController.deleteUser);
router.get('/technicians', authenticate, authorize('admin', 'operator', 'engineer'), authController.listTechnicians);

module.exports = router;
