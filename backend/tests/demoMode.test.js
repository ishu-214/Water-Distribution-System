const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_demo_mode';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const {
  DistributionZone,
  Pipeline,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
} = require('../src/models');

let mongod;
let apiServer;
let baseUrl;
let mlServer;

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

describe('Live Demo Mode End-to-End (Normal & Leakage Scenarios)', () => {
  let token;
  let pipeline;

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_demo_test' } });
    await connectDB(mongod.getUri('water_leakage_demo_test'));

    mlServer = http.createServer((req, res) => {
      if (req.url === '/predict' && req.method === 'POST') {
        let raw = '';
        req.on('data', (c) => { raw += c; });
        req.on('end', () => {
          const f = JSON.parse(raw);
          const ratio = f.pressure_bar / Math.max(0.5, f.max_pressure_bar || 6.0);
          const leak = ratio < 0.65 || f.acoustic_db > 50;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            leak_detected: leak,
            leak_probability: leak ? 0.89 : 0.04,
            severity: leak ? 'high' : 'none',
            leakage_type: leak ? 'joint_leak' : 'no_leak',
            estimated_loss_lph: leak ? 640 : 0,
            model_name: 'RandomForestClassifier',
            model_version: '1.0.0',
          }));
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => mlServer.listen(0, '127.0.0.1', resolve));
    process.env.ML_SERVICE_URL = `http://127.0.0.1:${mlServer.address().port}`;

    await new Promise((resolve) => {
      apiServer = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${apiServer.address().port}`;

    const { User } = require('../src/models');
    const { signToken, hashToken } = require('../src/middleware/auth');
    const opUser = new User({ name: 'Demo Tester', email: 'demotester@waternet.local', password: 'Password123!', role: 'operator' });
    token = signToken(opUser);
    opUser.activeTokenHash = hashToken(token);
    await opUser.save();

    const zone = await DistributionZone.create({
      zoneCode: 'ZONE-DEMO-1',
      name: 'Demo Zone 1',
      district: 'Central',
      targetPressureBar: 4.0,
      isDemoData: true,
    });

    pipeline = await Pipeline.create({
      pipelineCode: 'PIPE-DEMO-1',
      name: 'Demo Main 1',
      zoneId: zone._id,
      material: 'ductile_iron',
      diameterMm: 350,
      lengthMeters: 1800,
      installYear: 2016,
      maxPressureBar: 6.0,
      status: 'active',
      isDemoData: true,
    });
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => mlServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('rejects unauthenticated access to /api/demo/simulate (401)', async () => {
    const res = await request('POST', '/api/demo/simulate', { pipelineId: pipeline._id, scenario: 'normal' });
    assert.equal(res.status, 401);
  });

  it('Scenario A (Normal Operation): stores reading & normal prediction without creating an alert', async () => {
    const res = await request(
      'POST',
      '/api/demo/simulate',
      { pipelineId: pipeline._id, scenario: 'normal' },
      token
    );

    assert.equal(res.status, 201);
    assert.equal(res.data.scenario, 'normal');
    assert.equal(res.data.reading.isDemoData, true);
    assert.equal(res.data.prediction.leakDetected, false);
    assert.equal(res.data.prediction.severity, 'none');
    assert.equal(res.data.alert, null);

    const updatedPipe = await Pipeline.findById(pipeline._id);
    assert.equal(updatedPipe.status, 'active');
  });

  it('Scenario B (Potential Leakage): stores reading & leak prediction, creates alert, and updates pipeline & dashboard', async () => {
    const res = await request(
      'POST',
      '/api/demo/simulate',
      { pipelineId: pipeline._id, scenario: 'leakage' },
      token
    );

    assert.equal(res.status, 201);
    assert.equal(res.data.scenario, 'leakage');
    assert.equal(res.data.prediction.leakDetected, true);
    assert.equal(res.data.prediction.isDemoData, true);
    assert.ok(res.data.alert);
    assert.equal(res.data.alert.isDemoData, true);

    const updatedPipe = await Pipeline.findById(pipeline._id);
    assert.equal(updatedPipe.status, 'leak_suspected');

    const dash = await request('GET', '/api/reports/dashboard', null, token);
    assert.equal(dash.status, 200);
    assert.equal(dash.data.counts.totalReadings, 2);
    assert.equal(dash.data.counts.totalPredictions, 2);
    assert.equal(dash.data.counts.activeLeaks, 1);
    assert.equal(dash.data.counts.normalPredictions, 1);
    assert.equal(dash.data.counts.openAlerts, 1);

    const activity = await request('GET', '/api/demo/activity', null, token);
    assert.equal(activity.status, 200);
    assert.equal(activity.data.length, 2);

    assert.equal(await SensorReading.countDocuments({ isDemoData: true }), 2);
    assert.equal(await LeakagePrediction.countDocuments({ isDemoData: true }), 2);
    assert.equal(await LeakageAlert.countDocuments({ isDemoData: true }), 1);
  });
});
