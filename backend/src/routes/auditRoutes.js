const express = require('express');
const auditController = require('../controllers/auditController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);
router.get('/', authorize('admin'), auditController.listAuditLogs);
router.delete('/', authorize('admin'), auditController.deleteAllAuditLogs);

module.exports = router;
