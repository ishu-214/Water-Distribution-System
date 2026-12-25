const express = require('express');
const alertController = require('../controllers/alertController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', authorize('admin', 'operator', 'engineer', 'viewer', 'technician'), alertController.list);
router.get('/:id', authorize('admin', 'operator', 'engineer', 'viewer', 'technician'), alertController.getById);
router.post('/', authorize('admin', 'operator', 'engineer'), alertController.create);
router.patch('/:id/acknowledge', authorize('admin', 'operator', 'engineer'), alertController.acknowledgeAlert);
router.patch('/:id/investigate', authorize('admin', 'operator', 'engineer'), alertController.investigateAlert);
router.patch('/:id/verify', authorize('admin', 'operator', 'engineer'), alertController.verifyAlert);
router.patch('/:id/false-alarm', authorize('admin', 'operator', 'engineer'), alertController.markFalseAlarm);
router.patch('/:id/resolve', authorize('admin', 'operator', 'engineer'), alertController.resolveAlert);
router.put('/:id', authorize('admin', 'operator', 'engineer'), alertController.update);
router.delete('/:id', authorize('admin', 'operator', 'engineer'), alertController.remove);

module.exports = router;
