const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_compliance';
process.env.NODE_ENV = 'test';
process.env.ALERT_GROUPING_WINDOW_MINUTES = '15';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const {
  User,
  DistributionZone,
  Pipeline,
  Sensor,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  CitizenComplaint,
} = require('../src/models');
const { signToken, hashToken } = require('../src/middleware/auth');

let mongod;
let apiServer;
let baseUrl;
let mlMockServer;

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

async function createAuthedUser(name, email, role) {
  const user = new User({ name, email, password: 'Password123!', role });
  const token = signToken(user);
  user.activeTokenHash = hashToken(token);
  await user.save();
  return { user, token };
}

describe('Concept Document Compliance Audit Verification', () => {
  let operator;
  let technician;
  let citizen;
  let zone;
  let pipeline;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri('leakvision_compliance_test'));

    mlMockServer = require('http').createServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ status: 'ok', model_name: 'RandomForestClassifier', model_version: '1.0.0' }));
      }
      if (req.url === '/predict' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(
          JSON.stringify({
            leak_detected: true,
            leak_probability: 0.91,
            severity: 'high',
            leakage_type: 'joint_leak',
            estimated_loss_lph: 1450,
            model_name: 'RandomForestClassifier',
            model_version: '1.0.0',
            contributing_factors: ['Low pressure ratio', 'Elevated flow rate'],
          })
        );
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => mlMockServer.listen(0, '127.0.0.1', resolve));
    const mlPort = mlMockServer.address().port;
    process.env.ML_SERVICE_URL = `http://127.0.0.1:${mlPort}`;

    await new Promise((resolve) => {
      apiServer = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${apiServer.address().port}`;

    operator = await createAuthedUser('Op One', 'op.comp@leakvision.test', 'operator');
    technician = await createAuthedUser('Tech One', 'tech.comp@leakvision.test', 'technician');
    citizen = await createAuthedUser('Citizen One', 'cit.comp@leakvision.test', 'citizen');

    zone = await DistributionZone.create({
      zoneCode: 'Z-COMP-1',
      name: 'Compliance Zone',
      district: 'North',
      targetPressureBar: 4.0,
    });
    pipeline = await Pipeline.create({
      pipelineCode: 'PIPE-COMP-1',
      name: 'Compliance Main',
      zoneId: zone._id,
      material: 'ductile_iron',
      diameterMm: 300,
      lengthMeters: 500,
      installYear: 2015,
      maxPressureBar: 6.0,
    });
    await Sensor.create({
      sensorCode: 'SNS-COMP-1',
      name: 'Compliance Flow Sensor',
      pipelineId: pipeline._id,
      zoneId: zone._id,
      status: 'online',
    });
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await new Promise((resolve) => mlMockServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('enforces backend RBAC: blocks citizen from internal network/sensor/report/demo APIs', async () => {
    const blockedForCitizen = [
      ['GET', '/api/zones'],
      ['POST', '/api/zones', { zoneCode: 'X', name: 'X', district: 'X' }],
      ['GET', '/api/pipelines'],
      ['GET', '/api/sensor-readings'],
      ['GET', '/api/sensors'],
      ['GET', '/api/predictions'],
      ['GET', '/api/alerts'],
      ['GET', '/api/reports/operational'],
      ['GET', '/api/demo/activity'],
    ];

    for (const [method, path, body] of blockedForCitizen) {
      const res = await request(method, path, body, citizen.token);
      assert.equal(res.status, 403, `Expected 403 for citizen on ${method} ${path}, got ${res.status}`);
    }

    const techZones = await request('GET', '/api/zones', null, technician.token);
    assert.equal(techZones.status, 403);
    const techReports = await request('GET', '/api/reports/operational', null, technician.token);
    assert.equal(techReports.status, 403);
  });

  it('groups duplicate alerts within configurable window, records prediction outcome, and propagates incident closure', async () => {
    const readingPayload = {
      pipelineId: pipeline._id.toString(),
      sensorId: 'SNS-COMP-1',
      pressureBar: 1.7,
      flowRateLps: 94,
      acousticDb: 85,
    };

    const first = await request('POST', '/api/sensor-readings/analyze', readingPayload, operator.token);
    assert.equal(first.status, 201);
    assert.ok(first.data.alert?._id);

    const second = await request('POST', '/api/sensor-readings/analyze', readingPayload, operator.token);
    assert.equal(second.status, 201);
    assert.equal(second.data.alert._id, first.data.alert._id);

    const outcomeRes = await request(
      'PATCH',
      `/api/predictions/${first.data.prediction._id}/outcome`,
      { actualOutcome: 'confirmed_leak', outcomeNotes: 'Field crew confirmed joint leak' },
      operator.token
    );
    assert.equal(outcomeRes.status, 200);
    assert.equal(outcomeRes.data.actualOutcome, 'confirmed_leak');

    const compRes = await request(
      'POST',
      '/api/complaints',
      {
        category: 'pipeline_leakage',
        title: 'Water pooling near sector 4',
        description: 'Visible leak on main road',
        location: 'Sector 4',
        address: '42 Main St',
        pipelineId: pipeline._id.toString(),
        zoneId: zone._id.toString(),
      },
      citizen.token
    );
    assert.equal(compRes.status, 201);

    const incRes = await request(
      'POST',
      '/api/incidents',
      {
        alertId: first.data.alert._id,
        dueDate: '2026-12-31',
        priority: 'high',
      },
      operator.token
    );
    assert.equal(incRes.status, 201);
    assert.ok(incRes.data.dueDate);

    const assignRes = await request(
      'PATCH',
      `/api/incidents/${incRes.data._id}/assign`,
      { technicianId: technician.user._id.toString(), dueDate: '2026-12-30' },
      operator.token
    );
    assert.equal(assignRes.status, 200);

    const acceptRes = await request(
      'PATCH',
      `/api/incidents/${incRes.data._id}/repair`,
      { actionType: 'accept', notes: 'En route' },
      technician.token
    );
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.data.status, 'accepted');

    const submitRes = await request(
      'PATCH',
      `/api/incidents/${incRes.data._id}/repair`,
      { actionType: 'submit_completion', action: 'Replaced joint seal', partsUsed: '300mm gasket' },
      technician.token
    );
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.data.status, 'awaiting_verification');

    const verifyRes = await request(
      'PATCH',
      `/api/incidents/${incRes.data._id}/verify`,
      { approved: true },
      operator.token
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.status, 'resolved');

    const closeRes = await request(
      'PATCH',
      `/api/incidents/${incRes.data._id}/close`,
      { note: 'Verified complete' },
      operator.token
    );
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.data.status, 'closed');

    const updatedAlert = await LeakageAlert.findById(first.data.alert._id);
    assert.equal(updatedAlert.status, 'resolved');
    const updatedPipe = await Pipeline.findById(pipeline._id);
    assert.equal(updatedPipe.status, 'active');

    const opReport = await request('GET', '/api/reports/operational', null, operator.token);
    assert.equal(opReport.status, 200);
    assert.equal(opReport.data.summary.sensorAvailabilityPercent, 100);
    assert.equal(opReport.data.summary.resolvedAlerts, 1);
  });
});
