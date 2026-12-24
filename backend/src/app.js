const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');

const authRoutes = require('./routes/authRoutes');
const zoneRoutes = require('./routes/zoneRoutes');
const pipelineRoutes = require('./routes/pipelineRoutes');
const sensorRoutes = require('./routes/sensorRoutes');
const predictionRoutes = require('./routes/predictionRoutes');
const alertRoutes = require('./routes/alertRoutes');
const reportRoutes = require('./routes/reportRoutes');
const demoRoutes = require('./routes/demoRoutes');
const { checkMlHealth } = require('./services/mlService');
const { addClient } = require('./services/syncEvents');
const { authenticate } = require('./middleware/auth');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.get('/api/health', async (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  let mlStatus = 'unreachable';
  try {
    const mlHealth = await checkMlHealth();
    mlStatus = mlHealth.status || 'ok';
  } catch {
    mlStatus = 'unreachable';
  }

  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'ok' : 'degraded',
    database: {
      type: 'mongodb',
      state: dbReady ? 'connected' : 'disconnected',
      name: mongoose.connection.name || 'water_leakage_db',
    },
    mlService: mlStatus,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/events', authenticate, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ status: 'ok' })}\n\n`);
  addClient(res);
});

app.use('/api/auth', authRoutes);
app.use('/api/zones', zoneRoutes);
app.use('/api/pipelines', pipelineRoutes);
app.use('/api/sensor-readings', sensorRoutes);
app.use('/api/predictions', predictionRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/demo', demoRoutes);

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use(errorHandler);

module.exports = app;
