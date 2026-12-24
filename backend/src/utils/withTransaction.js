const mongoose = require('mongoose');

/**
 * Execute work inside a MongoDB transaction when supported (replica set),
 * falling back to direct execution on standalone local MongoDB instances.
 */
async function withSafeTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    const msg = err.message || '';
    if (
      msg.includes('Transaction numbers are only allowed on a replica set') ||
      msg.includes('does not support retryable writes') ||
      err.code === 20
    ) {
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

module.exports = { withSafeTransaction };
