const express = require('express');
const alertController = require('../controllers/alertController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', alertController.list);
router.get('/:id', alertController.getById);
router.post('/', authorize('admin', 'engineer', 'operator'), alertController.create);
router.patch('/:id/acknowledge', authorize('admin', 'engineer', 'operator'), alertController.acknowledgeAlert);
router.patch('/:id/resolve', authorize('admin', 'engineer', 'operator'), alertController.resolveAlert);
router.put('/:id', authorize('admin', 'engineer', 'operator'), alertController.update);
router.delete('/:id', authorize('admin'), alertController.remove);

module.exports = router;
