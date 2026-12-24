require('dotenv').config();
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { ensureDemoData } = require('./seed/seedData');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    try {
      await ensureDemoData();
    } catch (seedErr) {
      console.error('[Server] Demo data initialization warning:', seedErr.message);
    }
    const server = app.listen(PORT, () => {
      console.log(`[Server] Express API running on http://127.0.0.1:${PORT}`);
    });

    const shutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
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
