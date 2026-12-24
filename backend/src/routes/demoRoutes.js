const express = require('express');
const demoController = require('../controllers/demoController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.post('/simulate', demoController.simulateReading);
router.get('/activity', demoController.getSimulationActivity);
router.delete('/', demoController.deleteAllDemoData);

module.exports = router;
