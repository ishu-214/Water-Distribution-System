const express = require('express');
const sensorController = require('../controllers/sensorController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', sensorController.list);
router.get('/:id', sensorController.getById);
router.post('/', authorize('admin', 'engineer', 'operator'), sensorController.create);
router.post('/analyze', authorize('admin', 'engineer', 'operator'), sensorController.ingestAndAnalyze);
router.put('/:id', authorize('admin', 'engineer'), sensorController.update);
router.delete('/:id', authorize('admin'), sensorController.remove);

module.exports = router;
