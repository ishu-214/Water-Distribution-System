const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.JWT_SECRET = 'test_jwt_secret_stage1to4';
process.env.NODE_ENV = 'test';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const {
  User,
  DistributionZone,
  Pipeline,
  LeakagePrediction,
  LeakageAlert,
  SensorReading,
} = require('../src/models');
const { signToken, hashToken } = require('../src/middleware/auth');

let mongod;
let apiServer;
let baseUrl;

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

describe('LEAKVISION ML — Stages 1–4 Complete Workflow', () => {
  let adminToken, operatorToken, techToken, citizenToken, citizen2Token;
  let adminUser, techUser, zone, pipeline, sensor, alertDoc;

  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'leakvision_stage1to4_test' } });
    await connectDB(mongod.getUri('leakvision_stage1to4_test'));

    const mkUser = async (name, email, role) => {
      const u = await User.create({ name, email, password: 'Password123!', role });
      const t = signToken(u);
      u.activeTokenHash = hashToken(t);
      await u.save();
      return { user: u, token: t };
    };

    ({ user: adminUser, token: adminToken } = await mkUser('Admin One', 'admin1@waternet.local', 'admin'));
    ({ token: operatorToken } = await mkUser('Operator One', 'op1@waternet.local', 'operator'));
    ({ user: techUser, token: techToken } = await mkUser('Tech One', 'tech1@waternet.local', 'technician'));
    ({ token: citizenToken } = await mkUser('Citizen One', 'cit1@waternet.local', 'citizen'));
    ({ token: citizen2Token } = await mkUser('Citizen Two', 'cit2@waternet.local', 'citizen'));

    zone = await DistributionZone.create({
      zoneCode: 'ZONE-S1',
      name: 'Stage Test Zone',
      district: 'Central',
      targetPressureBar: 4.0,
    });
    pipeline = await Pipeline.create({
      pipelineCode: 'PIPE-S1',
      name: 'Stage Test Pipe',
      zoneId: zone._id,
      material: 'ductile_iron',
      diameterMm: 300,
      lengthMeters: 1200,
      installYear: 2018,
    });

    await new Promise((resolve) => {
      apiServer = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${apiServer.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => apiServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  it('Stage 1: Sensor Health, CSV Import Validation, Alert Verification & False Alarm, Operational Report', async () => {
    const sRes = await request('POST', '/api/sensors', {
      sensorCode: 'SENS-S1',
      name: 'Stage Sensor 1',
      pipelineId: pipeline._id,
      batteryLevel: 90,
    }, operatorToken);
    assert.equal(sRes.status, 201);
    sensor = sRes.data;

    // Critical status generates notification
    const updSensor = await request('PUT', `/api/sensors/${sensor._id}`, { status: 'critical' }, operatorToken);
    assert.equal(updSensor.status, 200);

    // CSV Import: 1 valid + 1 invalid sensorId + 1 duplicate
    const csvRes = await request('POST', '/api/sensors/import-csv', {
      rows: [
        { sensorId: 'SENS-S1', pressureBar: 3.4, flowRateLps: 40, acousticDb: 35, recordedAt: '2026-12-25T10:00:00Z' },
        { sensorId: 'UNKNOWN-99', pressureBar: 3.4, flowRateLps: 40, acousticDb: 35 },
        { sensorId: 'SENS-S1', pressureBar: 3.4, flowRateLps: 40, acousticDb: 35, recordedAt: '2026-12-25T10:00:00Z' },
      ],
    }, operatorToken);
    assert.equal(csvRes.status, 201);
    assert.equal(csvRes.data.importedCount, 1);
    assert.equal(csvRes.data.failedCount, 2);

    // Alert verification & false alarm mandatory reason
    const reading = await SensorReading.create({
      pipelineId: pipeline._id,
      zoneId: zone._id,
      sensorId: 'SENS-S1',
      pressureBar: 1.5,
      flowRateLps: 90,
      acousticDb: 95,
    });
    const pred = await LeakagePrediction.create({
      sensorReadingId: reading._id,
      pipelineId: pipeline._id,
      zoneId: zone._id,
      leakDetected: true,
      leakProbability: 0.91,
      severity: 'high',
      leakageType: 'crack',
    });
    alertDoc = await LeakageAlert.create({
      predictionId: pred._id,
      pipelineId: pipeline._id,
      zoneId: zone._id,
      title: 'High Leak Alert',
      message: 'Crack detected',
      severity: 'high',
    });

    const badFalseAlarm = await request('PATCH', `/api/alerts/${alertDoc._id}/false-alarm`, {}, operatorToken);
    assert.equal(badFalseAlarm.status, 400);

    const verRes = await request('PATCH', `/api/alerts/${alertDoc._id}/verify`, { note: 'Confirmed' }, operatorToken);
    assert.equal(verRes.status, 200);
    assert.equal(verRes.data.status, 'verified');

    const opRep = await request('GET', '/api/reports/operational', null, operatorToken);
    assert.equal(opRep.status, 200);
    assert.equal(opRep.data.summary.verifiedAlerts, 1);
  });

  it('Stage 2: Incident creation, duplicate guard, technician assignment, repair, operator verify & close', async () => {
    const incRes = await request('POST', '/api/incidents', { alertId: alertDoc._id }, operatorToken);
    assert.equal(incRes.status, 201);
    const incId = incRes.data._id;

    // Duplicate guard
    const dupRes = await request('POST', '/api/incidents', { alertId: alertDoc._id }, operatorToken);
    assert.equal(dupRes.status, 409);

    // Technician cannot assign
    const techAssign = await request('PATCH', `/api/incidents/${incId}/assign`, { technicianId: techUser._id }, techToken);
    assert.equal(techAssign.status, 403);

    // Operator assigns technician
    const assignRes = await request('PATCH', `/api/incidents/${incId}/assign`, { technicianId: techUser._id }, operatorToken);
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.data.status, 'assigned');

    // Technician submits completion -> awaiting_verification
    const repRes = await request('PATCH', `/api/incidents/${incId}/repair`, {
      actionType: 'submit_completion',
      action: 'Replaced cracked flange',
      partsUsed: 'Flange kit',
    }, techToken);
    assert.equal(repRes.status, 200);
    assert.equal(repRes.data.status, 'awaiting_verification');

    // Operator rejects without reason -> 400, then approves -> resolved, then closes -> closed
    const badReject = await request('PATCH', `/api/incidents/${incId}/verify`, { approved: false }, operatorToken);
    assert.equal(badReject.status, 400);

    const approveRes = await request('PATCH', `/api/incidents/${incId}/verify`, { approved: true }, operatorToken);
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.status, 'resolved');

    const closeRes = await request('PATCH', `/api/incidents/${incId}/close`, {}, operatorToken);
    assert.equal(closeRes.status, 200);
    assert.equal(closeRes.data.status, 'closed');
  });

  it('Stage 3 & 4: Citizen isolation, Complaint-to-Incident conversion, Notifications, Audit Logs, Swagger', async () => {
    const cmpRes = await request('POST', '/api/complaints', {
      category: 'pipeline_leakage',
      title: 'Street corner leak',
      description: 'Water pooling near curb',
      location: 'Main St',
      address: '101 Main St',
    }, citizenToken);
    assert.equal(cmpRes.status, 201);

    // Citizen 2 cannot see Citizen 1's complaint
    const c2List = await request('GET', '/api/complaints', null, citizen2Token);
    assert.equal(c2List.status, 200);
    assert.equal(c2List.data.data.length, 0);

    // Operator converts complaint to incident
    const convRes = await request('POST', `/api/complaints/${cmpRes.data._id}/convert`, {}, operatorToken);
    assert.equal(convRes.status, 201);
    assert.ok(convRes.data.incident.incidentCode);

    // Notifications
    const notifRes = await request('GET', '/api/notifications', null, techToken);
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.notifications.length >= 1);

    // Audit Logs: operator forbidden (403), admin allowed (200)
    const opAudit = await request('GET', '/api/audit-logs', null, operatorToken);
    assert.equal(opAudit.status, 403);

    const adminAudit = await request('GET', '/api/audit-logs', null, adminToken);
    assert.equal(adminAudit.status, 200);
    assert.ok(adminAudit.data.data.length >= 1);

    // Swagger spec
    const swagRes = await request('GET', '/api-docs.json');
    assert.equal(swagRes.status, 200);
    assert.equal(swagRes.data.openapi, '3.0.3');

    // Admin-created technician account
    const staffRes = await request('POST', '/api/auth/users', {
      name: 'Staff Tech Two',
      email: 'tech2@waternet.local',
      password: 'Password123!',
      role: 'technician',
    }, adminToken);
    assert.equal(staffRes.status, 201);
    assert.equal(staffRes.data.user.role, 'technician');

    // Non-admin cannot create staff
    const opStaff = await request('POST', '/api/auth/users', {
      name: 'Denied',
      email: 'denied@waternet.local',
      password: 'Password123!',
      role: 'admin',
    }, operatorToken);
    assert.equal(opStaff.status, 403);

    // ML evaluation metrics from labelled alerts
    const evalRes = await request('GET', '/api/predictions/evaluation', null, operatorToken);
    assert.equal(evalRes.status, 200);
    assert.equal(evalRes.data.labelledOutcomes.sufficientData, true);
    assert.equal(evalRes.data.labelledOutcomes.truePositives, 1);
    assert.ok(adminUser._id);
  });
});
