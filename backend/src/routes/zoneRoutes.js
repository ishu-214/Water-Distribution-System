const express = require('express');
const zoneController = require('../controllers/zoneController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', zoneController.list);
router.get('/:id', zoneController.getById);
router.post('/', authorize('admin', 'engineer'), zoneController.create);
router.put('/:id', authorize('admin', 'engineer'), zoneController.update);
router.delete('/:id', authorize('admin'), zoneController.remove);

module.exports = router;
