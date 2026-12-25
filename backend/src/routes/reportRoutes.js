const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.use(authorize('admin', 'operator', 'engineer', 'viewer'));
router.get('/dashboard', reportController.getDashboardStats);
router.get('/operational', reportController.getOperationalReport);
router.get('/', reportController.list);
router.get('/:id', reportController.getById);
router.post('/generate', reportController.generateReport);
router.post('/', reportController.create);
router.put('/:id', reportController.update);
router.delete('/:id', reportController.remove);

module.exports = router;
