const express = require('express');
const sensorHealthController = require('../controllers/sensorHealthController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', authorize('admin', 'operator', 'engineer', 'technician', 'viewer'), sensorHealthController.listSensors);
router.get('/health-summary', authorize('admin', 'operator', 'engineer', 'technician', 'viewer'), sensorHealthController.getHealthSummary);
router.post('/', authorize('admin', 'operator', 'engineer'), sensorHealthController.createSensor);
router.post('/import-csv', authorize('admin', 'operator', 'engineer'), sensorHealthController.importCsvReadings);
router.put('/:id', authorize('admin', 'operator', 'engineer', 'technician'), sensorHealthController.updateSensor);
router.delete('/:id', authorize('admin', 'operator'), sensorHealthController.deleteSensor);

module.exports = router;
