const express = require('express');
const zoneController = require('../controllers/zoneController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', zoneController.list);
router.get('/:id', zoneController.getById);
router.post('/', zoneController.create);
router.put('/:id', zoneController.update);
router.delete('/:id', zoneController.remove);

module.exports = router;
