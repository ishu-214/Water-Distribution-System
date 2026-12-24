const express = require('express');
const sensorController = require('../controllers/sensorController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', sensorController.list);
router.get('/:id', sensorController.getById);
router.post('/', sensorController.create);
router.post('/analyze', sensorController.ingestAndAnalyze);
router.put('/:id', sensorController.update);
router.delete('/:id', sensorController.remove);

module.exports = router;
