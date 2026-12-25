const express = require('express');
const pipelineController = require('../controllers/pipelineController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', authorize('admin', 'operator', 'engineer', 'viewer', 'technician'), pipelineController.list);
router.get('/:id', authorize('admin', 'operator', 'engineer', 'viewer', 'technician'), pipelineController.getById);
router.post('/', authorize('admin', 'operator', 'engineer', 'viewer'), pipelineController.create);
router.put('/:id', authorize('admin', 'operator', 'engineer', 'viewer'), pipelineController.update);
router.delete('/:id', authorize('admin', 'operator', 'engineer', 'viewer'), pipelineController.remove);

module.exports = router;
