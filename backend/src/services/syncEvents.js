const clients = new Map();
const HEARTBEAT_MS = 25000;

function addClient(req, res) {
  req.socket?.setTimeout?.(0);
  req.socket?.setKeepAlive?.(true);
  res.setTimeout?.(0);

  const userId = req.user?._id ? String(req.user._id) : null;
  const role = req.user?.role || null;

  const cleanup = () => {
    const entry = clients.get(res);
    if (!entry) return;
    clearInterval(entry.heartbeat);
    clients.delete(res);
  };

  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) {
      cleanup();
      return;
    }
    try {
      res.write(': keep-alive\n\n');
    } catch {
      cleanup();
    }
  }, HEARTBEAT_MS);
  if (typeof heartbeat.unref === 'function') {
    heartbeat.unref();
  }

  clients.set(res, { res, userId, role, heartbeat });

  req.on('close', cleanup);
  req.on('aborted', cleanup);
  res.on('close', cleanup);
  res.on('error', cleanup);
}

function shouldReceiveEvent(client, resource, target) {
  if (client.role === 'citizen') {
    if (resource !== 'complaints' && resource !== 'notifications') {
      return false;
    }
  }

  if (target && (target.recipientId || (Array.isArray(target.targetRoles) && target.targetRoles.length > 0))) {
    const matchesUser = target.recipientId && client.userId === String(target.recipientId);
    const matchesRole = Array.isArray(target.targetRoles) && target.targetRoles.includes(client.role);
    return Boolean(matchesUser || matchesRole);
  }

  return true;
}

function emitDataChange(resource, action, id = null, target = null) {
  if (clients.size === 0) return;
  const payload = JSON.stringify({
    resource,
    action,
    id: id ? String(id) : null,
    timestamp: new Date().toISOString(),
  });
  for (const [res, client] of clients.entries()) {
    if (!shouldReceiveEvent(client, resource, target)) continue;
    if (res.writableEnded || res.destroyed) {
      clearInterval(client.heartbeat);
      clients.delete(res);
      continue;
    }
    try {
      res.write(`event: data-changed\ndata: ${payload}\n\n`);
    } catch {
      clearInterval(client.heartbeat);
      clients.delete(res);
    }
  }
}

function closeAllClients() {
  for (const [res, client] of clients.entries()) {
    clearInterval(client.heartbeat);
    try {
      if (!res.writableEnded) res.end();
    } catch {
      // ignore socket close errors during shutdown
    }
  }
  clients.clear();
}

module.exports = { addClient, emitDataChange, closeAllClients };
