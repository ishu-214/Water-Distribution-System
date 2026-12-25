const { AuditLog, SecurityAuditLog } = require('../models');

async function listAuditLogs(req, res, next) {
  try {
    const filter = {};
    if (req.query.module) filter.module = req.query.module;
    if (req.query.action) filter.action = req.query.action;
    if (req.query.search && String(req.query.search).trim()) {
      const rx = new RegExp(String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ module: rx }, { action: rx }, { recordId: rx }];
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit, 10) || 15), 100);
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('userId', 'name email role'),
      AuditLog.countDocuments(filter),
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

async function deleteAllAuditLogs(req, res, next) {
  try {
    const result = await AuditLog.deleteMany({ protectedFromBulkDelete: { $ne: true } });
    const deletedCount = result.deletedCount || 0;

    await Promise.all([
      SecurityAuditLog.create({
        actorId: req.user._id,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        action: 'delete_all_audit_logs',
        details: { deletedCount },
        ip: req.ip,
      }),
      AuditLog.create({
        userId: req.user._id,
        userRole: req.user.role,
        action: 'delete_all_audit_logs',
        module: 'audit',
        newState: { deletedCount },
        protectedFromBulkDelete: true,
        metadata: {
          ip: req.ip,
          method: req.method,
          path: req.originalUrl,
        },
      }),
    ]);

    res.json({
      message: `Deleted ${deletedCount} audit log entries. Immutable security audit trace recorded.`,
      deletedCount,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { listAuditLogs, deleteAllAuditLogs };
