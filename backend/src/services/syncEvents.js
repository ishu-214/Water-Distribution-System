const clients = new Set();

function addClient(res) {
  clients.add(res);
  res.on('close', () => {
    clients.delete(res);
  });
}

function emitDataChange(resource, action, id = null) {
  if (clients.size === 0) return;
  const payload = JSON.stringify({
    resource,
    action,
    id: id ? String(id) : null,
    timestamp: new Date().toISOString(),
  });
  for (const res of clients) {
    res.write(`event: data-changed\ndata: ${payload}\n\n`);
  }
}

module.exports = { addClient, emitDataChange };
