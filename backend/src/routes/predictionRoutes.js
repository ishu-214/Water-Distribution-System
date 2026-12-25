const express = require('express');
const predictionController = require('../controllers/predictionController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', authorize('admin', 'operator', 'engineer', 'viewer'), predictionController.list);
router.get('/evaluation', authorize('admin', 'operator', 'engineer', 'viewer'), predictionController.getEvaluationMetrics);
router.post('/retrain', authorize('admin'), predictionController.triggerRetrain);
router.get('/:id', authorize('admin', 'operator', 'engineer', 'viewer'), predictionController.getById);
router.post('/', authorize('admin', 'operator', 'engineer'), predictionController.create);
router.post('/predict/:readingId', authorize('admin', 'operator', 'engineer'), predictionController.runPredictionForReading);
router.patch('/:id/outcome', authorize('admin', 'operator', 'engineer'), predictionController.recordOutcome);
router.put('/:id', authorize('admin', 'operator', 'engineer'), predictionController.update);
router.delete('/:id', authorize('admin', 'operator', 'engineer'), predictionController.remove);

module.exports = router;
