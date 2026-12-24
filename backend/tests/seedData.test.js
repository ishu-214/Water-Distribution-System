const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';

const { connectDB, disconnectDB } = require('../src/config/db');
const {
  User,
  DistributionZone,
  Pipeline,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  Report,
} = require('../src/models');
const { ensureDemoData, resetDemoData } = require('../src/seed/seedData');

let mongod;
let mlServer;
let mlAvailable = true;

function startTestMlServer() {
  mlServer = http.createServer((req, res) => {
    if (!mlAvailable) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'ML service temporarily unavailable' }));
    }
    if (req.url === '/predict' && req.method === 'POST') {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const f = JSON.parse(raw);
        const ratio = f.pressure_bar / Math.max(0.5, f.max_pressure_bar || 6.0);
        const leakDetected = ratio < 0.65 || f.acoustic_db > 50;
        let severity = 'none';
        let leakageType = 'no_leak';
        let prob = 0.06;
        if (leakDetected) {
          if (f.acoustic_db >= 95) {
            severity = 'critical';
            leakageType = 'burst';
            prob = 0.96;
          } else if (f.acoustic_db >= 80) {
            severity = 'high';
            leakageType = 'crack';
            prob = 0.85;
          } else if (f.acoustic_db >= 65) {
            severity = 'medium';
            leakageType = 'joint_leak';
            prob = 0.72;
          } else {
            severity = 'low';
            leakageType = 'pinhole';
            prob = 0.61;
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          leak_detected: leakDetected,
          leak_probability: prob,
          severity,
          leakage_type: leakageType,
          estimated_loss_lph: leakDetected ? Math.round(f.flow_rate_lps * prob * 14.5) : 0,
          model_name: 'RandomForestClassifier',
          model_version: '1.0.0',
        }));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  return new Promise((resolve) => {
    mlServer.listen(0, '127.0.0.1', () => {
      process.env.ML_SERVICE_URL = `http://127.0.0.1:${mlServer.address().port}`;
      resolve();
    });
  });
}

describe('Automatic Idempotent Demo Data Seeding', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create({ instance: { dbName: 'water_leakage_seed_test' } });
    await connectDB(mongod.getUri('water_leakage_seed_test'));
    await startTestMlServer();
  });

  after(async () => {
    await new Promise((resolve) => mlServer.close(resolve));
    await disconnectDB();
    await mongod.stop();
  });

  beforeEach(async () => {
    mlAvailable = true;
    await Promise.all([
      User.deleteMany({}),
      DistributionZone.deleteMany({}),
      Pipeline.deleteMany({}),
      SensorReading.deleteMany({}),
      LeakagePrediction.deleteMany({}),
      LeakageAlert.deleteMany({}),
      Report.deleteMany({}),
    ]);
  });

  it('1. seeds 10 demo records for zones, pipelines, readings, predictions, reports, real ML alerts, and 0 users', async () => {
    const summary = await ensureDemoData();

    assert.equal(summary.zonesInserted, 10);
    assert.equal(summary.pipelinesInserted, 10);
    assert.equal(summary.readingsInserted, 10);
    assert.equal(summary.predictionsInserted, 10);
    assert.equal(summary.reportsInserted, 10);
    assert.equal(summary.mlAvailable, true);
    assert.ok(summary.alertsInserted > 0 && summary.alertsInserted <= 10);

    assert.equal(await User.countDocuments(), 0);
    assert.equal(await DistributionZone.countDocuments({ isDemoData: true }), 10);
    assert.equal(await Pipeline.countDocuments({ isDemoData: true }), 10);
    assert.equal(await SensorReading.countDocuments({ isDemoData: true }), 10);
    assert.equal(await LeakagePrediction.countDocuments({ isDemoData: true }), 10);
    assert.equal(await Report.countDocuments({ isDemoData: true }), 10);

    const leakPredCount = await LeakagePrediction.countDocuments({ leakDetected: true });
    assert.equal(await LeakageAlert.countDocuments(), leakPredCount);

    // Verify ObjectId relationships resolve properly
    const sampleAlert = await LeakageAlert.findOne().populate('predictionId pipelineId zoneId');
    assert.ok(sampleAlert.predictionId._id);
    assert.ok(sampleAlert.pipelineId._id);
    assert.ok(sampleAlert.zoneId._id);
  });

  it('2. prevents duplicate insertion on repeated startups', async () => {
    await ensureDemoData();
    const secondRun = await ensureDemoData();

    assert.equal(secondRun.zonesInserted, 0);
    assert.equal(secondRun.pipelinesInserted, 0);
    assert.equal(secondRun.readingsInserted, 0);
    assert.equal(secondRun.predictionsInserted, 0);
    assert.equal(secondRun.alertsInserted, 0);
    assert.equal(secondRun.reportsInserted, 0);
  });

  it('3. handles ML service unavailability on first boot and recovers missing predictions/alerts on next startup', async () => {
    mlAvailable = false;
    const firstBoot = await ensureDemoData();

    assert.equal(firstBoot.mlAvailable, false);
    assert.equal(firstBoot.zonesInserted, 10);
    assert.equal(firstBoot.pipelinesInserted, 10);
    assert.equal(firstBoot.readingsInserted, 10);
    assert.equal(firstBoot.predictionsInserted, 0);
    assert.equal(firstBoot.alertsInserted, 0);
    assert.equal(firstBoot.reportsInserted, 10);

    // Now ML service recovers
    mlAvailable = true;
    const secondBoot = await ensureDemoData();

    assert.equal(secondBoot.mlAvailable, true);
    assert.equal(secondBoot.zonesInserted, 0);
    assert.equal(secondBoot.pipelinesInserted, 0);
    assert.equal(secondBoot.readingsInserted, 0);
    assert.equal(secondBoot.predictionsInserted, 10);
    assert.ok(secondBoot.alertsInserted > 0);
    assert.equal(secondBoot.reportsInserted, 0);
  });

  it('4. completes interrupted prediction seeding without duplicating existing predictions', async () => {
    await ensureDemoData();
    // Simulate interruption by deleting 3 predictions and their alerts
    const predsToRemove = await LeakagePrediction.find().limit(3);
    const predIds = predsToRemove.map((p) => p._id);
    await LeakageAlert.deleteMany({ predictionId: { $in: predIds } });
    await LeakagePrediction.deleteMany({ _id: { $in: predIds } });

    const recovery = await ensureDemoData();
    assert.equal(recovery.predictionsInserted, 3);
    assert.equal(await LeakagePrediction.countDocuments(), 10);
  });

  it('5. preserves user accounts and user-created records during ensureDemoData and resetDemoData', async () => {
    const user = await User.create({
      name: 'Real User',
      email: 'realuser@waternet.local',
      password: 'Password123!',
    });
    const customZone = await DistributionZone.create({
      zoneCode: 'USER-ZONE-99',
      name: 'User Created Zone',
      district: 'Custom District',
      targetPressureBar: 4.0,
    });

    await ensureDemoData();
    // Existing zones > 0, so demo zones are not inserted over user data
    assert.equal(await DistributionZone.countDocuments(), 1);

    await resetDemoData();
    assert.equal(await User.countDocuments(), 1);
    assert.ok(await DistributionZone.findById(customZone._id));
    assert.ok(user._id);
  });
});
