const express = require('express');
const predictionController = require('../controllers/predictionController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', predictionController.list);
router.get('/:id', predictionController.getById);
router.post('/', predictionController.create);
router.post('/predict/:readingId', predictionController.runPredictionForReading);
router.put('/:id', predictionController.update);
router.delete('/:id', predictionController.remove);

module.exports = router;
