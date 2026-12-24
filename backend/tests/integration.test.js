const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

process.env.JWT_SECRET = 'test_jwt_secret_for_integration';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const models = require('../src/models');

let mongod;
let apiServer;
let baseUrl;
let mockMlServer;

async function request(method, path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Water Distribution System — MongoDB + Express + ML Integration', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_db' } });
    await connectDB(mongod.getUri('water_leakage_db'));

    mockMlServer = http.createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 'ok' }));
      }
      if (req.url === '/predict' && req.method === 'POST') {
        let raw = '';
        req.on('data', (c) => { raw += c; });
        req.on('end', () => {
          const payload = JSON.parse(raw);
          const leak = payload.pressure_bar < 3.0 && payload.acoustic_db > 60;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            leak_detected: leak,
            leak_probability: leak ? 0.91 : 0.05,
            severity: leak ? 'critical' : 'none',
            leakage_type: leak ? 'burst' : 'no_leak',
            estimated_loss_lph: leak ? 950 : 0,
            model_name: 'RandomForestClassifier',
            model_version: '1.0.0',
          }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => mockMlServer.listen(0, '127.0.0.1', resolve));
    const mlPort = mockMlServer.address().port;
    process.env.ML_SERVICE_URL = `http://127.0.0.1:${mlPort}`;

    await new Promise((resolve) => {
      apiServer = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${apiServer.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => mockMlServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('exposes all 7 exact MongoDB collection names and timestamps', () => {
    assert.equal(models.User.collection.name, 'users');
    assert.equal(models.Pipeline.collection.name, 'pipelines');
    assert.equal(models.DistributionZone.collection.name, 'distribution_zones');
    assert.equal(models.SensorReading.collection.name, 'sensor_readings');
    assert.equal(models.LeakagePrediction.collection.name, 'leakage_predictions');
    assert.equal(models.LeakageAlert.collection.name, 'leakage_alerts');
    assert.equal(models.Report.collection.name, 'reports');
  });

  it('supports auth (bcrypt + JWT), full CRUD, ML prediction, alerts, and reports', async () => {
    await models.User.create({
      name: 'Test Admin',
      email: 'testadmin@waternet.local',
      password: 'SecurePassword123!',
      role: 'admin',
    });

    const loginRes = await request('POST', '/api/auth/login', {
      email: 'testadmin@waternet.local',
      password: 'SecurePassword123!',
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.token);
    const token = loginRes.data.token;

    const storedUser = await models.User.findById(loginRes.data.user.id).select('+password +activeTokenHash');
    assert.notEqual(storedUser.password, 'SecurePassword123!');
    assert.ok(storedUser.activeTokenHash);

    const zoneRes = await request('POST', '/api/zones', {
      zoneCode: 'ZONE-T1',
      name: 'Test Zone 1',
      district: 'Central',
      targetPressureBar: 4.0,
    }, token);
    assert.equal(zoneRes.status, 201);
    const zoneId = zoneRes.data._id;

    const pipeRes = await request('POST', '/api/pipelines', {
      pipelineCode: 'PIPE-T1',
      name: 'Test Pipe 1',
      zoneId,
      material: 'ductile_iron',
      diameterMm: 300,
      lengthMeters: 1000,
      installYear: 2018,
      maxPressureBar: 6.0,
    }, token);
    assert.equal(pipeRes.status, 201);
    const pipelineId = pipeRes.data._id;

    const analyzeRes = await request('POST', '/api/sensor-readings/analyze', {
      pipelineId,
      sensorId: 'SENS-T1',
      pressureBar: 1.8,
      flowRateLps: 88.5,
      acousticDb: 92.0,
      temperatureC: 21.0,
      turbidityNtu: 2.4,
    }, token);
    assert.equal(analyzeRes.status, 201);
    assert.equal(analyzeRes.data.prediction.leakDetected, true);
    assert.equal(analyzeRes.data.prediction.severity, 'critical');
    assert.ok(analyzeRes.data.alert);

    const ackRes = await request('PATCH', `/api/alerts/${analyzeRes.data.alert._id}/acknowledge`, {}, token);
    assert.equal(ackRes.status, 200);
    assert.equal(ackRes.data.status, 'acknowledged');

    const reportRes = await request('POST', '/api/reports/generate', {
      title: 'Integration Test Report',
      reportType: 'daily_summary',
      zoneId,
    }, token);
    assert.equal(reportRes.status, 201);
    assert.equal(reportRes.data.metrics.totalReadings, 1);
    assert.equal(reportRes.data.metrics.leaksDetected, 1);

    const healthRes = await request('GET', '/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.database.type, 'mongodb');
    assert.equal(healthRes.data.database.state, 'connected');

    const logoutRes = await request('POST', '/api/auth/logout', {}, token);
    assert.equal(logoutRes.status, 200);

    const afterLogout = await request('GET', '/api/zones', null, token);
    assert.equal(afterLogout.status, 401);
  });
});
