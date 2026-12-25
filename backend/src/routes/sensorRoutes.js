const express = require('express');
const sensorController = require('../controllers/sensorController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', authorize('admin', 'operator', 'engineer', 'viewer', 'technician'), sensorController.list);
router.get('/:id', authorize('admin', 'operator', 'engineer', 'viewer', 'technician'), sensorController.getById);
router.post('/', authorize('admin', 'operator', 'engineer', 'viewer'), sensorController.create);
router.post('/analyze', authorize('admin', 'operator', 'engineer', 'viewer'), sensorController.ingestAndAnalyze);
router.put('/:id', authorize('admin', 'operator', 'engineer', 'viewer'), sensorController.update);
router.delete('/:id', authorize('admin', 'operator', 'engineer', 'viewer'), sensorController.remove);

module.exports = router;
