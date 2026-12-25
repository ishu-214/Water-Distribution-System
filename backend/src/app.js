const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');

const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');

const authRoutes = require('./routes/authRoutes');
const zoneRoutes = require('./routes/zoneRoutes');
const pipelineRoutes = require('./routes/pipelineRoutes');
const sensorHealthRoutes = require('./routes/sensorHealthRoutes');
const sensorRoutes = require('./routes/sensorRoutes');
const predictionRoutes = require('./routes/predictionRoutes');
const alertRoutes = require('./routes/alertRoutes');
const incidentRoutes = require('./routes/incidentRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const auditRoutes = require('./routes/auditRoutes');
const reportRoutes = require('./routes/reportRoutes');
const demoRoutes = require('./routes/demoRoutes');
const { checkMlHealth } = require('./services/mlService');
const { addClient } = require('./services/syncEvents');
const { authenticate } = require('./middleware/auth');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  helmet({
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') {
  app.use(
    morgan('dev', {
      skip: (req) => req.path === '/api/events',
    })
  );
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
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ status: 'ok', role: req.user.role })}\n\n`);
  addClient(req, res);
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api-docs.json', (req, res) => res.json(swaggerSpec));

app.use('/api/auth', authRoutes);
app.use('/api/zones', zoneRoutes);
app.use('/api/pipelines', pipelineRoutes);
app.use('/api/sensors', sensorHealthRoutes);
app.use('/api/sensor-readings', sensorRoutes);
app.use('/api/predictions', predictionRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/demo', demoRoutes);

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use(errorHandler);

module.exports = app;
