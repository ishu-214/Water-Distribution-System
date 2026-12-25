const crypto = require('crypto');
const { Incident, LeakageAlert, CitizenComplaint, Pipeline, User } = require('../models');
const { emitDataChange } = require('../services/syncEvents');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

async function listIncidents(req, res, next) {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.priority) filter.priority = req.query.priority;

    if (req.user.role === 'technician' || req.query.mine === 'true') {
      filter.assignedTechnicianId = req.user._id;
    } else if (req.query.assignedTechnicianId) {
      filter.assignedTechnicianId = req.query.assignedTechnicianId;
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 10), 100);
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      Incident.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('pipelineId zoneId alertId complaintId assignedTechnicianId createdBy verifiedBy'),
      Incident.countDocuments(filter),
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

async function createIncident(req, res, next) {
  try {
    const { alertId, title, description, pipelineId, zoneId, sensorId, location, priority, dueDate, force } = req.body || {};

    let sourceAlert = null;
    if (alertId) {
      sourceAlert = await LeakageAlert.findById(alertId);
      if (!sourceAlert) return res.status(404).json({ error: 'Source leakage alert not found' });

      if (!force) {
        const dup = await Incident.findOne({ alertId: sourceAlert._id });
        if (dup) {
          return res.status(409).json({
            error: `Incident ${dup.incidentCode} already exists for this alert. Pass force: true to create a separate incident.`,
          });
        }
      }
    }

    const incidentCode = `INC-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const incident = await Incident.create({
      incidentCode,
      title: title || sourceAlert?.title || 'Water Distribution Incident',
      description: description || sourceAlert?.message || 'Manual incident report',
      alertId: sourceAlert?._id,
      pipelineId: pipelineId || sourceAlert?.pipelineId,
      zoneId: zoneId || sourceAlert?.zoneId,
      sensorId,
      location: location || 'Network Sector',
      priority: priority || (sourceAlert?.severity === 'critical' ? 'critical' : sourceAlert?.severity || 'medium'),
      dueDate: dueDate ? new Date(dueDate) : undefined,
      status: 'open',
      createdBy: req.user._id,
      history: [{ status: 'open', note: 'Incident created', changedBy: req.user._id }],
    });

    await logAudit({ req, action: 'create_incident', module: 'incidents', recordId: incident._id, newState: incident.toObject() });
    emitDataChange('incidents', 'create', incident._id);
    res.status(201).json(incident);
  } catch (err) {
    next(err);
  }
}

async function assignTechnician(req, res, next) {
  try {
    const { technicianId, dueDate } = req.body || {};
    if (!technicianId) return res.status(400).json({ error: 'technicianId is required' });

    const technician = await User.findById(technicianId);
    if (!technician || technician.role !== 'technician') {
      return res.status(400).json({ error: 'Selected user is not an active maintenance technician' });
    }

    const existing = await Incident.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    const incident = await Incident.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          assignedTechnicianId: technician._id,
          assignedAt: new Date(),
          ...(dueDate ? { dueDate: new Date(dueDate) } : {}),
          status: 'assigned',
        },
        $push: {
          history: {
            status: 'assigned',
            note: `Assigned to technician ${technician.name}`,
            changedBy: req.user._id,
          },
        },
      },
      { new: true, runValidators: true }
    ).populate('pipelineId zoneId assignedTechnicianId');

    await createNotification({
      recipientId: technician._id,
      type: 'incident_assigned',
      title: `Assigned Incident ${incident.incidentCode}`,
      message: `You have been assigned to "${incident.title}" (Priority: ${incident.priority}).`,
      module: 'incidents',
      relatedId: incident._id,
      sendEmail: true,
    });

    await logAudit({
      req,
      action: 'assign_technician',
      module: 'incidents',
      recordId: incident._id,
      previousState: { assignedTechnicianId: existing.assignedTechnicianId, status: existing.status },
      newState: { assignedTechnicianId: technician._id, status: 'assigned' },
    });
    emitDataChange('incidents', 'assign', incident._id);
    res.json(incident);
  } catch (err) {
    next(err);
  }
}

async function updateRepair(req, res, next) {
  try {
    const { actionType, action, notes, partsUsed, beforePhoto, afterPhoto } = req.body || {};
    const existing = await Incident.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    if (
      req.user.role === 'technician' &&
      existing.assignedTechnicianId &&
      existing.assignedTechnicianId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ error: 'You can only update repairs for incidents assigned to you' });
    }

    const nextStatus =
      actionType === 'submit_completion'
        ? 'awaiting_verification'
        : actionType === 'accept'
          ? 'accepted'
          : actionType === 'awaiting_parts'
            ? 'awaiting_parts'
            : 'in_progress';
    const record = {
      action: action || (actionType === 'submit_completion' ? 'Submitted repair for verification' : 'Repair progress update'),
      notes,
      partsUsed,
      beforePhoto,
      afterPhoto,
      technicianId: req.user._id,
      recordedAt: new Date(),
    };

    const incident = await Incident.findByIdAndUpdate(
      req.params.id,
      {
        $set: { status: nextStatus },
        $push: {
          maintenanceRecords: record,
          history: {
            status: nextStatus,
            note: record.action,
            changedBy: req.user._id,
          },
        },
      },
      { new: true, runValidators: true }
    ).populate('pipelineId zoneId assignedTechnicianId');

    if (nextStatus === 'awaiting_verification') {
      await createNotification({
        targetRoles: ['admin', 'operator'],
        type: 'repair_submitted',
        title: `Verification Needed: ${incident.incidentCode}`,
        message: `Technician ${req.user.name} submitted repair completion for "${incident.title}".`,
        module: 'incidents',
        relatedId: incident._id,
      });
    }

    await logAudit({
      req,
      action: 'update_repair',
      module: 'maintenance',
      recordId: incident._id,
      previousState: { status: existing.status },
      newState: { status: nextStatus, action: record.action },
    });
    emitDataChange('incidents', 'repair', incident._id);
    res.json(incident);
  } catch (err) {
    next(err);
  }
}

async function verifyRepair(req, res, next) {
  try {
    const { approved, rejectionReason } = req.body || {};
    const existing = await Incident.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Incident not found' });

    if (approved === false && (!rejectionReason || !String(rejectionReason).trim())) {
      return res.status(400).json({ error: 'Rejection reason is required when returning a repair' });
    }

    const nextStatus = approved ? 'resolved' : 'in_progress';
    const note = approved
      ? 'Repair verified and approved by network operator'
      : `Repair rejected: ${rejectionReason.trim()}`;

    const incident = await Incident.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: nextStatus,
          verifiedBy: req.user._id,
          verifiedAt: new Date(),
          rejectionReason: approved ? undefined : rejectionReason.trim(),
        },
        $push: {
          history: {
            status: nextStatus,
            note,
            changedBy: req.user._id,
          },
        },
      },
      { new: true, runValidators: true }
    );

    if (existing.assignedTechnicianId) {
      await createNotification({
        recipientId: existing.assignedTechnicianId,
        type: approved ? 'repair_approved' : 'repair_rejected',
        title: `Incident ${existing.incidentCode} ${approved ? 'Resolved' : 'Returned'}`,
        message: note,
        module: 'incidents',
        relatedId: incident._id,
        sendEmail: true,
      });
    }

    await logAudit({
      req,
      action: approved ? 'verify_repair_approve' : 'verify_repair_reject',
      module: 'incidents',
      recordId: incident._id,
      previousState: { status: existing.status },
      newState: { status: nextStatus },
    });
    emitDataChange('incidents', 'verify', incident._id);
    res.json(incident);
  } catch (err) {
    next(err);
  }
}

async function closeIncident(req, res, next) {
  try {
    const existing = await Incident.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Incident not found' });
    if (existing.status !== 'resolved') {
      return res.status(400).json({ error: 'Only resolved incidents can be closed' });
    }

    const incident = await Incident.findByIdAndUpdate(
      req.params.id,
      {
        $set: { status: 'closed' },
        $push: {
          history: {
            status: 'closed',
            note: req.body?.note || 'Incident closed after verification',
            changedBy: req.user._id,
          },
        },
      },
      { new: true }
    );

    if (existing.alertId) {
      await LeakageAlert.findByIdAndUpdate(existing.alertId, {
        $set: {
          status: 'resolved',
          resolvedBy: req.user._id,
          resolvedAt: new Date(),
          resolutionNotes: req.body?.note || `Resolved via incident ${existing.incidentCode}`,
        },
        $push: {
          history: {
            status: 'resolved',
            note: `Resolved via incident ${existing.incidentCode} closure`,
            changedBy: req.user._id,
          },
        },
      });
      emitDataChange('alerts', 'resolve', existing.alertId);
    }

    if (existing.complaintId) {
      await CitizenComplaint.findByIdAndUpdate(existing.complaintId, {
        $set: {
          status: 'resolved',
          resolutionNotes: req.body?.note || `Resolved via incident ${existing.incidentCode}`,
        },
        $push: {
          history: {
            status: 'resolved',
            note: `Linked incident ${existing.incidentCode} closed`,
            changedBy: req.user._id,
          },
        },
      });
      emitDataChange('complaints', 'update', existing.complaintId);
    }

    if (existing.pipelineId) {
      const remainingOpen = await LeakageAlert.exists({
        pipelineId: existing.pipelineId,
        status: { $in: ['open', 'acknowledged', 'investigating', 'verified'] },
      });
      if (!remainingOpen) {
        await Pipeline.findByIdAndUpdate(existing.pipelineId, { status: 'active' });
        emitDataChange('pipelines', 'update', existing.pipelineId);
      }
    }

    await logAudit({
      req,
      action: 'close_incident',
      module: 'incidents',
      recordId: incident._id,
      previousState: { status: existing.status },
      newState: { status: 'closed' },
    });
    emitDataChange('incidents', 'close', incident._id);
    res.json(incident);
  } catch (err) {
    next(err);
  }
}

async function deleteIncident(req, res, next) {
  try {
    const doc = await Incident.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Incident not found' });
    await logAudit({ req, action: 'delete_incident', module: 'incidents', recordId: doc._id });
    emitDataChange('incidents', 'delete', doc._id);
    res.json({ message: 'Incident deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listIncidents,
  createIncident,
  assignTechnician,
  updateRepair,
  verifyRepair,
  closeIncident,
  deleteIncident,
};
