const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_cross_sync';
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

describe('Cross-Module Data Synchronization', () => {
  let token;
  let zone;

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_sync_test' } });
    await connectDB(mongod.getUri('water_leakage_sync_test'));

    mlServer = http.createServer((req, res) => {
      if (req.url === '/predict' && req.method === 'POST') {
        let raw = '';
        req.on('data', (c) => { raw += c; });
        req.on('end', () => {
          const f = JSON.parse(raw);
          const leak = f.acoustic_db > 60;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            leak_detected: leak,
            leak_probability: leak ? 0.92 : 0.05,
            severity: leak ? 'critical' : 'none',
            leakage_type: leak ? 'burst' : 'no_leak',
            estimated_loss_lph: leak ? 900 : 0,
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
    const opUser = new User({ name: 'Sync Engineer', email: 'sync@waternet.local', password: 'Password123!', role: 'operator' });
    token = signToken(opUser);
    opUser.activeTokenHash = hashToken(token);
    await opUser.save();

    const zoneRes = await request('POST', '/api/zones', {
      zoneCode: 'ZONE-SYNC-01',
      name: 'Sync Zone',
      district: 'Central',
      targetPressureBar: 4.0,
    }, token);
    zone = zoneRes.data;
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => mlServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('synchronizes Dashboard, Predictions, Alerts, Reports, and SSE events across CRUD operations', async () => {
    // 1. Create a user pipeline -> Dashboard updates
    const pipeRes = await request('POST', '/api/pipelines', {
      pipelineCode: 'PIPE-SYNC-01',
      name: 'User Main Line',
      zoneId: zone._id,
      material: 'hdpe',
      diameterMm: 300,
      lengthMeters: 1500,
      installYear: 2020,
      maxPressureBar: 6.0,
    }, token);
    assert.equal(pipeRes.status, 201);
    const userPipeId = pipeRes.data._id;

    let dash = await request('GET', '/api/reports/dashboard', null, token);
    assert.equal(dash.data.counts.totalPipelines, 1);
    assert.equal(dash.data.counts.activePipelines, 1);
    assert.equal(dash.data.counts.activeZones, 1);

    // 2. Update pipeline status -> Dashboard reflects status change
    const updPipe = await request('PUT', `/api/pipelines/${userPipeId}`, { status: 'leak_suspected' }, token);
    assert.equal(updPipe.status, 200);
    dash = await request('GET', '/api/reports/dashboard', null, token);
    assert.equal(dash.data.counts.leakSuspectedPipelines, 1);
    assert.equal(dash.data.counts.activePipelines, 0);

    // 3. Ingest sensor reading + ML prediction -> creates alert, updates predictions & dashboard
    const analyzeRes = await request('POST', '/api/sensor-readings/analyze', {
      pipelineId: userPipeId,
      sensorId: 'SENS-SYNC-01',
      pressureBar: 1.5,
      flowRateLps: 92.0,
      acousticDb: 96.0,
      temperatureC: 22.0,
      turbidityNtu: 2.8,
    }, token);
    assert.equal(analyzeRes.status, 201);
    const alertId = analyzeRes.data.alert._id;

    dash = await request('GET', '/api/reports/dashboard', null, token);
    assert.equal(dash.data.counts.totalReadings, 1);
    assert.equal(dash.data.counts.totalPredictions, 1);
    assert.equal(dash.data.counts.activeLeaks, 1);
    assert.equal(dash.data.counts.openAlerts, 1);

    // 4. Resolve alert -> Dashboard openAlerts & resolvedAlerts update
    const resolveRes = await request('PATCH', `/api/alerts/${alertId}/resolve`, {
      status: 'resolved',
      resolutionNotes: 'Repaired in test',
    }, token);
    assert.equal(resolveRes.status, 200);

    dash = await request('GET', '/api/reports/dashboard', null, token);
    assert.equal(dash.data.counts.openAlerts, 0);
    assert.equal(dash.data.counts.resolvedAlerts, 1);

    // 5. Generate report -> reflects real aggregated counts
    const repRes = await request('POST', '/api/reports/generate', {
      title: 'Sync Verification Report',
      reportType: 'daily_summary',
      zoneId: zone._id,
    }, token);
    assert.equal(repRes.status, 201);
    assert.equal(repRes.data.metrics.totalReadings, 1);
    assert.equal(repRes.data.metrics.leaksDetected, 1);
    assert.equal(repRes.data.metrics.resolvedAlerts, 1);

    // 6. Delete user pipeline -> totalPipelines becomes 0 while historical reading & prediction remain for audit
    const delUserPipe = await request('DELETE', `/api/pipelines/${userPipeId}`, null, token);
    assert.equal(delUserPipe.status, 200);
    dash = await request('GET', '/api/reports/dashboard', null, token);
    assert.equal(dash.data.counts.totalPipelines, 0);
    assert.equal(await SensorReading.countDocuments({ pipelineId: userPipeId }), 1);
    assert.equal(await LeakagePrediction.countDocuments({ pipelineId: userPipeId }), 1);

    // 7. Create & delete a DEMO pipeline -> cleans up dependent demo records cleanly
    const demoPipe = await Pipeline.create({
      pipelineCode: 'PIPE-DEMO-CLEAN',
      name: 'Demo Clean Pipe',
      zoneId: zone._id,
      material: 'ductile_iron',
      diameterMm: 250,
      lengthMeters: 1000,
      installYear: 2015,
      isDemoData: true,
      source: 'seed_demo',
    });
    const demoRead = await SensorReading.create({
      pipelineId: demoPipe._id,
      zoneId: zone._id,
      sensorId: 'SENS-DEMO-CLEAN',
      pressureBar: 2.0,
      flowRateLps: 80,
      acousticDb: 85,
      isDemoData: true,
      source: 'seed_demo',
    });
    const demoPred = await LeakagePrediction.create({
      sensorReadingId: demoRead._id,
      pipelineId: demoPipe._id,
      zoneId: zone._id,
      leakDetected: true,
      leakProbability: 0.88,
      severity: 'high',
      isDemoData: true,
      source: 'seed_demo',
    });
    await LeakageAlert.create({
      predictionId: demoPred._id,
      pipelineId: demoPipe._id,
      zoneId: zone._id,
      title: 'Demo Alert',
      message: 'Demo leak',
      severity: 'high',
      isDemoData: true,
      source: 'seed_demo',
    });

    const delDemoPipe = await request('DELETE', `/api/pipelines/${demoPipe._id}`, null, token);
    assert.equal(delDemoPipe.status, 200);
    assert.equal(await SensorReading.countDocuments({ pipelineId: demoPipe._id }), 0);
    assert.equal(await LeakagePrediction.countDocuments({ pipelineId: demoPipe._id }), 0);
    assert.equal(await LeakageAlert.countDocuments({ pipelineId: demoPipe._id }), 0);
  });
});
