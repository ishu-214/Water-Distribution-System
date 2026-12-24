const express = require('express');
const pipelineController = require('../controllers/pipelineController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', pipelineController.list);
router.get('/:id', pipelineController.getById);
router.post('/', authorize('admin', 'engineer'), pipelineController.create);
router.put('/:id', authorize('admin', 'engineer', 'operator'), pipelineController.update);
router.delete('/:id', authorize('admin'), pipelineController.remove);

module.exports = router;
