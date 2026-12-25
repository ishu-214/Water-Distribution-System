const express = require('express');
const incidentController = require('../controllers/incidentController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', authorize('admin', 'operator', 'engineer', 'technician'), incidentController.listIncidents);
router.post('/', authorize('admin', 'operator', 'engineer'), incidentController.createIncident);
router.patch('/:id/assign', authorize('admin', 'operator', 'engineer'), incidentController.assignTechnician);
router.patch('/:id/repair', authorize('admin', 'operator', 'technician'), incidentController.updateRepair);
router.patch('/:id/verify', authorize('admin', 'operator', 'engineer'), incidentController.verifyRepair);
router.patch('/:id/close', authorize('admin', 'operator'), incidentController.closeIncident);
router.delete('/:id', authorize('admin', 'operator'), incidentController.deleteIncident);

module.exports = router;
