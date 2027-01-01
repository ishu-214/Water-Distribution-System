require('dotenv').config();
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { ensureDemoData, seedDefaultUsers } = require('./seed/seedData');
const { closeAllClients } = require('./services/syncEvents');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    try {
      await ensureDemoData();
      if (
        process.env.NODE_ENV !== 'production' &&
        process.env.SEED_ADMIN_PASSWORD &&
        process.env.SEED_OPERATOR_PASSWORD &&
        process.env.SEED_TECHNICIAN_PASSWORD
      ) {
        await seedDefaultUsers();
      }
    } catch (seedErr) {
      console.error('[Server] Demo data initialization warning:', seedErr.message);
    }
    const server = app.listen(PORT, () => {
      console.log(`[Server] Express API running on http://127.0.0.1:${PORT}`);
    });
    server.keepAliveTimeout = 65000;
    server.headersTimeout = 66000;

    process.on('unhandledRejection', (reason) => {
      console.error('[Server] Unhandled Promise Rejection:', reason?.message || reason);
    });

    process.on('uncaughtException', (err) => {
      console.error('[Server] Uncaught Exception:', err?.message || err);
    });

    const shutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
      closeAllClients();
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[Server] Startup aborted due to database connection error:', err.message);
    process.exit(1);
  }
}

startServer();
