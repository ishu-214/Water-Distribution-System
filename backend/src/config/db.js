const mongoose = require('mongoose');

const DEFAULT_MONGODB_URI = 'mongodb://127.0.0.1:27017/water_leakage_db';

/**
 * Connect to local MongoDB using Mongoose with explicit connection error handling.
 */
async function connectDB(uri = process.env.MONGODB_URI || DEFAULT_MONGODB_URI) {
  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => {
    console.log(`[MongoDB] Connected to ${mongoose.connection.name} at ${mongoose.connection.host}:${mongoose.connection.port}`);
  });

  mongoose.connection.on('error', (err) => {
    console.error('[MongoDB] Connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[MongoDB] Disconnected from MongoDB');
  });

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });
    return conn;
  } catch (err) {
    console.error(`[MongoDB] Failed to connect to ${uri}: ${err.message}`);
    throw err;
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

module.exports = { connectDB, disconnectDB, DEFAULT_MONGODB_URI };
