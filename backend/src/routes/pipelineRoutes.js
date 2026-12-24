const express = require('express');
const pipelineController = require('../controllers/pipelineController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', pipelineController.list);
router.get('/:id', pipelineController.getById);
router.post('/', pipelineController.create);
router.put('/:id', pipelineController.update);
router.delete('/:id', pipelineController.remove);

module.exports = router;
