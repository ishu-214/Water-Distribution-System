const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/dashboard', reportController.getDashboardStats);
router.get('/', reportController.list);
router.get('/:id', reportController.getById);
router.post('/generate', authorize('admin', 'engineer', 'operator'), reportController.generateReport);
router.post('/', authorize('admin', 'engineer'), reportController.create);
router.put('/:id', authorize('admin', 'engineer'), reportController.update);
router.delete('/:id', authorize('admin'), reportController.remove);

module.exports = router;
