const express = require('express');
const reportController = require('../controllers/reportController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/dashboard', reportController.getDashboardStats);
router.get('/', reportController.list);
router.get('/:id', reportController.getById);
router.post('/generate', reportController.generateReport);
router.post('/', reportController.create);
router.put('/:id', reportController.update);
router.delete('/:id', reportController.remove);

module.exports = router;
