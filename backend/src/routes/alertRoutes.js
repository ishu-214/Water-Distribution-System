const express = require('express');
const alertController = require('../controllers/alertController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', alertController.list);
router.get('/:id', alertController.getById);
router.post('/', alertController.create);
router.patch('/:id/acknowledge', alertController.acknowledgeAlert);
router.patch('/:id/resolve', alertController.resolveAlert);
router.put('/:id', alertController.update);
router.delete('/:id', alertController.remove);

module.exports = router;
