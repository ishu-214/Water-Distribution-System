const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { CitizenComplaint, Incident } = require('../models');
const { COMPLAINT_UPLOAD_DIR } = require('../middleware/upload');
const { emitDataChange } = require('../services/syncEvents');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

function cleanupUploadedFile(file) {
  if (file?.path) {
    fs.unlink(file.path, () => {});
  }
}

async function listComplaints(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === 'citizen') {
      filter.citizenId = req.user._id;
    } else if (req.query.status) {
      filter.status = req.query.status;
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 10), 100);
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      CitizenComplaint.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('citizenId zoneId pipelineId linkedIncidentId'),
      CitizenComplaint.countDocuments(filter),
    ]);

    res.json({
      data: docs,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
}

async function createComplaint(req, res, next) {
  try {
    const { category, title, description, location, address, imageData, zoneId, pipelineId } = req.body || {};
    if (!category || !title || !description || !location || !address) {
      cleanupUploadedFile(req.file);
      return res.status(400).json({ error: 'Category, title, description, location, and address are required' });
    }

    if (imageData && String(imageData).length > 750000) {
      cleanupUploadedFile(req.file);
      return res.status(400).json({ error: 'Uploaded image exceeds maximum allowed size (500 KB)' });
    }

    const complaintCode = `CMP-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const complaintId = new mongoose.Types.ObjectId();
    const hasEvidence = Boolean(req.file || imageData);

    const complaint = await CitizenComplaint.create({
      _id: complaintId,
      complaintCode,
      citizenId: req.user._id,
      category,
      title: title.trim(),
      description: description.trim(),
      location: location.trim(),
      address: address.trim(),
      imageData: imageData || undefined,
      imageUrl: hasEvidence ? `/api/complaints/${complaintId}/evidence` : undefined,
      evidenceFile: req.file
        ? {
            filename: req.file.filename,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
            size: req.file.size,
          }
        : undefined,
      zoneId: zoneId || undefined,
      pipelineId: pipelineId || undefined,
      status: 'submitted',
      history: [{ status: 'submitted', note: 'Complaint submitted by citizen', changedBy: req.user._id }],
    });

    await createNotification({
      targetRoles: ['admin', 'operator'],
      type: 'new_complaint',
      title: `New Citizen Complaint ${complaintCode}`,
      message: `${title.trim()} at ${location.trim()}`,
      module: 'complaints',
      relatedId: complaint._id,
    });
    await logAudit({ req, action: 'submit_complaint', module: 'complaints', recordId: complaint._id });
    emitDataChange('complaints', 'create', complaint._id);
    res.status(201).json(complaint);
  } catch (err) {
    cleanupUploadedFile(req.file);
    next(err);
  }
}

async function getComplaintEvidence(req, res, next) {
  try {
    const complaint = await CitizenComplaint.findById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    const isOwner = complaint.citizenId.toString() === req.user._id.toString();
    const isStaff = ['admin', 'operator', 'engineer', 'technician'].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return res.status(403).json({ error: 'Insufficient permissions to view this complaint evidence' });
    }

    if (complaint.evidenceFile?.filename) {
      const safeName = path.basename(complaint.evidenceFile.filename);
      const filePath = path.join(COMPLAINT_UPLOAD_DIR, safeName);
      if (fs.existsSync(filePath)) {
        res.setHeader('Content-Type', complaint.evidenceFile.mimeType || 'application/octet-stream');
        res.setHeader('Cache-Control', 'private, max-age=300');
        return res.sendFile(filePath);
      }
    }

    if (complaint.imageData && typeof complaint.imageData === 'string') {
      const match = complaint.imageData.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        const mimeType = match[1];
        const buffer = Buffer.from(match[2], 'base64');
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Cache-Control', 'private, max-age=300');
        return res.send(buffer);
      }
    }

    return res.status(404).json({ error: 'No evidence image found for this complaint' });
  } catch (err) {
    next(err);
  }
}

async function updateComplaintStatus(req, res, next) {
  try {
    const { status, resolutionNotes } = req.body || {};
    const existing = await CitizenComplaint.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Complaint not found' });

    const complaint = await CitizenComplaint.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: status || existing.status,
          resolutionNotes: resolutionNotes ?? existing.resolutionNotes,
        },
        $push: {
          history: {
            status: status || existing.status,
            note: resolutionNotes || `Status updated to ${status}`,
            changedBy: req.user._id,
          },
        },
      },
      { new: true, runValidators: true }
    );

    await createNotification({
      recipientId: existing.citizenId,
      type: 'complaint_updated',
      title: `Complaint ${existing.complaintCode} Updated`,
      message: `Your complaint status is now "${complaint.status.replace(/_/g, ' ')}".`,
      module: 'complaints',
      relatedId: complaint._id,
      sendEmail: complaint.status === 'resolved',
    });
    await logAudit({
      req,
      action: 'update_complaint_status',
      module: 'complaints',
      recordId: complaint._id,
      previousState: { status: existing.status },
      newState: { status: complaint.status },
    });
    emitDataChange('complaints', 'update', complaint._id);
    res.json(complaint);
  } catch (err) {
    next(err);
  }
}

async function convertToIncident(req, res, next) {
  try {
    const existing = await CitizenComplaint.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Complaint not found' });
    if (existing.linkedIncidentId) {
      return res.status(409).json({ error: 'Complaint has already been converted to an incident' });
    }

    const incidentCode = `INC-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const incident = await Incident.create({
      incidentCode,
      title: `[Citizen Report] ${existing.title}`,
      description: existing.description,
      complaintId: existing._id,
      pipelineId: req.body?.pipelineId || existing.pipelineId,
      zoneId: req.body?.zoneId || existing.zoneId,
      location: `${existing.location} (${existing.address})`,
      priority: req.body?.priority || 'medium',
      status: 'open',
      createdBy: req.user._id,
      history: [
        {
          status: 'open',
          note: `Converted from citizen complaint ${existing.complaintCode}`,
          changedBy: req.user._id,
        },
      ],
    });

    const updatedComplaint = await CitizenComplaint.findByIdAndUpdate(
      existing._id,
      {
        $set: { status: 'assigned', linkedIncidentId: incident._id },
        $push: {
          history: {
            status: 'assigned',
            note: `Verified and converted to incident ${incidentCode}`,
            changedBy: req.user._id,
          },
        },
      },
      { new: true }
    );

    await createNotification({
      recipientId: existing.citizenId,
      type: 'complaint_converted',
      title: `Complaint ${existing.complaintCode} Assigned`,
      message: `Your complaint has been verified and linked to incident ${incidentCode}.`,
      module: 'complaints',
      relatedId: existing._id,
    });
    await logAudit({
      req,
      action: 'convert_complaint_to_incident',
      module: 'complaints',
      recordId: existing._id,
      newState: { incidentId: incident._id, incidentCode },
    });
    emitDataChange('complaints', 'convert', existing._id);
    emitDataChange('incidents', 'create', incident._id);

    res.status(201).json({ complaint: updatedComplaint, incident });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listComplaints,
  createComplaint,
  getComplaintEvidence,
  updateComplaintStatus,
  convertToIncident,
};
