const express = require('express');
const complaintController = require('../controllers/complaintController');
const { authenticate, authorize } = require('../middleware/auth');
const { uploadComplaintEvidence } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);
router.get('/', complaintController.listComplaints);
router.get('/:id/evidence', complaintController.getComplaintEvidence);
router.post('/', uploadComplaintEvidence, complaintController.createComplaint);
router.patch('/:id/status', authorize('admin', 'operator', 'engineer'), complaintController.updateComplaintStatus);
router.post('/:id/convert', authorize('admin', 'operator', 'engineer'), complaintController.convertToIncident);

module.exports = router;
