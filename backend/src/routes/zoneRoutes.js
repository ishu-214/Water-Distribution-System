const express = require('express');
const zoneController = require('../controllers/zoneController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.use(authorize('admin', 'operator', 'engineer', 'viewer'));
router.get('/', zoneController.list);
router.get('/:id', zoneController.getById);
router.post('/', zoneController.create);
router.put('/:id', zoneController.update);
router.delete('/:id', zoneController.remove);

module.exports = router;
