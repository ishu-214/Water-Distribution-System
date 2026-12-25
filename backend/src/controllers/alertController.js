const { LeakageAlert, Incident } = require('../models');
const { createCrudHandlers } = require('./crudFactory');
const { emitDataChange } = require('../services/syncEvents');
const { logAudit } = require('../services/auditService');
const { createNotification } = require('../services/notificationService');

const baseCrud = createCrudHandlers(LeakageAlert, {
  name: 'Leakage alert',
  resource: 'alerts',
  populate: 'pipelineId zoneId predictionId assignedTo acknowledgedBy verifiedBy resolvedBy',
  filterFields: ['status', 'severity', 'pipelineId', 'zoneId'],
});

async function acknowledgeAlert(req, res, next) {
  try {
    const existing = await LeakageAlert.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leakage alert not found' });

    const alert = await LeakageAlert.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: 'acknowledged',
          acknowledgedBy: req.user._id,
          acknowledgedAt: new Date(),
        },
        $push: {
          history: {
            status: 'acknowledged',
            note: req.body?.note || 'Alert acknowledged by operator',
            changedBy: req.user._id,
            changedAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true }
    );

    await logAudit({
      req,
      action: 'acknowledge_alert',
      module: 'alerts',
      recordId: alert._id,
      previousState: { status: existing.status },
      newState: { status: alert.status },
    });
    emitDataChange('alerts', 'acknowledge', alert._id);
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

async function investigateAlert(req, res, next) {
  try {
    const { assignedTo, investigationNotes } = req.body || {};
    const existing = await LeakageAlert.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leakage alert not found' });

    const alert = await LeakageAlert.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: 'investigating',
          assignedTo: assignedTo || req.user._id,
          investigationNotes: investigationNotes || existing.investigationNotes,
        },
        $push: {
          history: {
            status: 'investigating',
            note: investigationNotes || 'Investigation started',
            changedBy: req.user._id,
            changedAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true }
    );

    await logAudit({
      req,
      action: 'investigate_alert',
      module: 'alerts',
      recordId: alert._id,
      previousState: { status: existing.status },
      newState: { status: alert.status, assignedTo: alert.assignedTo },
    });
    emitDataChange('alerts', 'investigate', alert._id);
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

async function verifyAlert(req, res, next) {
  try {
    const existing = await LeakageAlert.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leakage alert not found' });

    const note = req.body?.note || 'Leakage verified by network operator';
    const alert = await LeakageAlert.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: 'verified',
          verifiedBy: req.user._id,
          verifiedAt: new Date(),
          investigationNotes: req.body?.investigationNotes || existing.investigationNotes,
        },
        $push: {
          history: {
            status: 'verified',
            note,
            changedBy: req.user._id,
            changedAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true }
    );

    await createNotification({
      targetRoles: ['admin', 'operator'],
      type: 'alert_verified',
      title: `Verified Leakage: ${alert.title}`,
      message: note,
      module: 'alerts',
      relatedId: alert._id,
    });
    await logAudit({
      req,
      action: 'verify_alert',
      module: 'alerts',
      recordId: alert._id,
      previousState: { status: existing.status },
      newState: { status: alert.status },
    });
    emitDataChange('alerts', 'verify', alert._id);
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

async function markFalseAlarm(req, res, next) {
  try {
    const { reason } = req.body || {};
    if (typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ error: 'A mandatory reason is required to mark an alert as a false alarm' });
    }

    const existing = await LeakageAlert.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leakage alert not found' });

    const alert = await LeakageAlert.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: 'false_positive',
          falseAlarmReason: reason.trim(),
          resolvedBy: req.user._id,
          resolvedAt: new Date(),
          resolutionNotes: `False Alarm: ${reason.trim()}`,
        },
        $push: {
          history: {
            status: 'false_positive',
            note: reason.trim(),
            changedBy: req.user._id,
            changedAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true }
    );

    await logAudit({
      req,
      action: 'mark_false_alarm',
      module: 'alerts',
      recordId: alert._id,
      previousState: { status: existing.status },
      newState: { status: alert.status, falseAlarmReason: alert.falseAlarmReason },
    });
    emitDataChange('alerts', 'false_alarm', alert._id);
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

async function resolveAlert(req, res, next) {
  try {
    const { status = 'resolved', resolutionNotes } = req.body || {};
    const existing = await LeakageAlert.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leakage alert not found' });

    const alert = await LeakageAlert.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status,
          resolvedBy: req.user._id,
          resolvedAt: new Date(),
          resolutionNotes,
        },
        $push: {
          history: {
            status,
            note: resolutionNotes || 'Alert resolved',
            changedBy: req.user._id,
            changedAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true }
    );

    await logAudit({
      req,
      action: 'resolve_alert',
      module: 'alerts',
      recordId: alert._id,
      previousState: { status: existing.status },
      newState: { status: alert.status },
    });
    emitDataChange('alerts', 'resolve', alert._id);
    res.json(alert);
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  const originalJson = res.json.bind(res);
  res.json = async (payload) => {
    try {
      const items = Array.isArray(payload) ? payload : payload?.data;
      if (Array.isArray(items) && items.length > 0) {
        const ids = items.map((a) => a._id);
        const linked = await Incident.find({ alertId: { $in: ids } }).select('_id alertId incidentCode status').lean();
        const byAlert = new Map(linked.map((inc) => [String(inc.alertId), inc]));
        const enriched = items.map((a) => {
          const obj = typeof a.toObject === 'function' ? a.toObject() : a;
          return { ...obj, linkedIncident: byAlert.get(String(obj._id)) || null };
        });
        return originalJson(Array.isArray(payload) ? enriched : { ...payload, data: enriched });
      }
    } catch {
      // fall through to original payload
    }
    return originalJson(payload);
  };
  return baseCrud.list(req, res, next);
}

module.exports = {
  ...baseCrud,
  list,
  acknowledgeAlert,
  investigateAlert,
  verifyAlert,
  markFalseAlarm,
  resolveAlert,
};
