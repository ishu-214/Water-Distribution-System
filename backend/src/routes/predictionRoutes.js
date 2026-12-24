const express = require('express');
const predictionController = require('../controllers/predictionController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', predictionController.list);
router.get('/:id', predictionController.getById);
router.post('/', authorize('admin', 'engineer'), predictionController.create);
router.post('/predict/:readingId', authorize('admin', 'engineer', 'operator'), predictionController.runPredictionForReading);
router.put('/:id', authorize('admin', 'engineer'), predictionController.update);
router.delete('/:id', authorize('admin'), predictionController.remove);

module.exports = router;
