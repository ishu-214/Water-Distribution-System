const { AuditLog } = require('../models');

const SENSITIVE_KEYS = new Set(['password', 'activeTokenHash', 'token', 'jwt', 'secret']);

function redact(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redact);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = v && typeof v === 'object' ? redact(v) : v;
    }
  }
  return out;
}

async function logAudit({
  req,
  user,
  action,
  module,
  recordId = null,
  previousState = null,
  newState = null,
}) {
  try {
    const actor = user || req?.user;
    await AuditLog.create({
      userId: actor?._id || undefined,
      userRole: actor?.role || 'anonymous',
      action,
      module,
      recordId: recordId ? String(recordId) : undefined,
      previousState: redact(previousState),
      newState: redact(newState),
      metadata: req
        ? {
            ip: req.ip || req.socket?.remoteAddress,
            method: req.method,
            path: req.originalUrl,
          }
        : undefined,
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit entry:', err.message);
  }
}

module.exports = { logAudit };
