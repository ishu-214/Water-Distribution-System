require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const {
  User,
  DistributionZone,
  Pipeline,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  Report,
} = require('../models');

async function seed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    DistributionZone.deleteMany({}),
    Pipeline.deleteMany({}),
    SensorReading.deleteMany({}),
    LeakagePrediction.deleteMany({}),
    LeakageAlert.deleteMany({}),
    Report.deleteMany({}),
  ]);

  const admin = await User.create({
    name: 'System Admin',
    email: 'admin@waternet.local',
    password: 'AdminPassword123!',
    role: 'admin',
    department: 'Network Control',
  });

  const engineer = await User.create({
    name: 'Maya Patel',
    email: 'engineer@waternet.local',
    password: 'EngineerPassword123!',
    role: 'engineer',
    department: 'Leakage Analytics',
  });

  const zones = await DistributionZone.insertMany([
    {
      zoneCode: 'ZONE-NORTH-01',
      name: 'North Industrial Sector',
      district: 'North District',
      populationServed: 48000,
      areaSqKm: 14.5,
      targetPressureBar: 4.2,
      status: 'warning',
      managerId: engineer._id,
    },
    {
      zoneCode: 'ZONE-CENT-02',
      name: 'Central Municipal Grid',
      district: 'Central District',
      populationServed: 112000,
      areaSqKm: 22.0,
      targetPressureBar: 3.8,
      status: 'normal',
      managerId: admin._id,
    },
    {
      zoneCode: 'ZONE-SOUTH-03',
      name: 'South Residential Valley',
      district: 'South District',
      populationServed: 64500,
      areaSqKm: 18.2,
      targetPressureBar: 3.5,
      status: 'critical',
      managerId: engineer._id,
    },
  ]);

  const pipelines = await Pipeline.insertMany([
    {
      pipelineCode: 'PIPE-N101',
      name: 'North Trunk Main A',
      zoneId: zones[0]._id,
      material: 'ductile_iron',
      diameterMm: 450,
      lengthMeters: 2400,
      installYear: 2012,
      maxPressureBar: 6.5,
      status: 'leak_suspected',
      location: { startLat: 12.9716, startLng: 77.5946, endLat: 12.9812, endLng: 77.6041 },
    },
    {
      pipelineCode: 'PIPE-C204',
      name: 'Central Feeder B',
      zoneId: zones[1]._id,
      material: 'hdpe',
      diameterMm: 300,
      lengthMeters: 1650,
      installYear: 2019,
      maxPressureBar: 5.5,
      status: 'active',
      location: { startLat: 12.9611, startLng: 77.5842, endLat: 12.9698, endLng: 77.5920 },
    },
    {
      pipelineCode: 'PIPE-S309',
      name: 'South Sub-Main C',
      zoneId: zones[2]._id,
      material: 'cast_iron',
      diameterMm: 250,
      lengthMeters: 1920,
      installYear: 1998,
      maxPressureBar: 5.0,
      status: 'leak_suspected',
      location: { startLat: 12.9352, startLng: 77.6245, endLat: 12.9440, endLng: 77.6311 },
    },
  ]);

  const now = Date.now();
  const readings = await SensorReading.insertMany([
    {
      pipelineId: pipelines[0]._id,
      zoneId: zones[0]._id,
      sensorId: 'SENS-N101-A',
      pressureBar: 2.35,
      flowRateLps: 68.4,
      acousticDb: 79.5,
      temperatureC: 22.1,
      turbidityNtu: 1.4,
      recordedAt: new Date(now - 3600 * 1000),
      recordedBy: engineer._id,
    },
    {
      pipelineId: pipelines[1]._id,
      zoneId: zones[1]._id,
      sensorId: 'SENS-C204-A',
      pressureBar: 3.85,
      flowRateLps: 31.2,
      acousticDb: 28.0,
      temperatureC: 20.5,
      turbidityNtu: 0.4,
      recordedAt: new Date(now - 1800 * 1000),
      recordedBy: engineer._id,
    },
    {
      pipelineId: pipelines[2]._id,
      zoneId: zones[2]._id,
      sensorId: 'SENS-S309-B',
      pressureBar: 1.75,
      flowRateLps: 84.9,
      acousticDb: 94.2,
      temperatureC: 23.4,
      turbidityNtu: 2.9,
      recordedAt: new Date(now - 900 * 1000),
      recordedBy: admin._id,
    },
  ]);

  const predictions = await LeakagePrediction.insertMany([
    {
      sensorReadingId: readings[0]._id,
      pipelineId: pipelines[0]._id,
      zoneId: zones[0]._id,
      leakDetected: true,
      leakProbability: 0.86,
      severity: 'high',
      leakageType: 'joint_leak',
      estimatedLossLph: 420,
      modelName: 'RandomForestClassifier',
      modelVersion: '1.0.0',
      predictedAt: new Date(now - 3590 * 1000),
    },
    {
      sensorReadingId: readings[1]._id,
      pipelineId: pipelines[1]._id,
      zoneId: zones[1]._id,
      leakDetected: false,
      leakProbability: 0.08,
      severity: 'none',
      leakageType: 'no_leak',
      estimatedLossLph: 0,
      modelName: 'RandomForestClassifier',
      modelVersion: '1.0.0',
      predictedAt: new Date(now - 1790 * 1000),
    },
    {
      sensorReadingId: readings[2]._id,
      pipelineId: pipelines[2]._id,
      zoneId: zones[2]._id,
      leakDetected: true,
      leakProbability: 0.96,
      severity: 'critical',
      leakageType: 'burst',
      estimatedLossLph: 1180,
      modelName: 'RandomForestClassifier',
      modelVersion: '1.0.0',
      predictedAt: new Date(now - 890 * 1000),
    },
  ]);

  await LeakageAlert.insertMany([
    {
      predictionId: predictions[0]._id,
      pipelineId: pipelines[0]._id,
      zoneId: zones[0]._id,
      title: 'HIGH Leakage Detected on PIPE-N101',
      message: 'Joint leak suspected at SENS-N101-A (86% probability, est. 420 L/h).',
      severity: 'high',
      status: 'acknowledged',
      acknowledgedBy: engineer._id,
      acknowledgedAt: new Date(now - 3000 * 1000),
    },
    {
      predictionId: predictions[2]._id,
      pipelineId: pipelines[2]._id,
      zoneId: zones[2]._id,
      title: 'CRITICAL Leakage Detected on PIPE-S309',
      message: 'Possible pipe burst at SENS-S309-B (96% probability, est. 1180 L/h).',
      severity: 'critical',
      status: 'open',
    },
  ]);

  await Report.create({
    title: 'Initial Water Distribution Network Baseline Report',
    reportType: 'daily_summary',
    zoneId: zones[0]._id,
    generatedBy: admin._id,
    periodStart: new Date(now - 24 * 3600 * 1000),
    periodEnd: new Date(now),
    summary: 'Baseline telemetry across 3 distribution zones with 2 active leakage alerts.',
    metrics: {
      totalReadings: 3,
      leaksDetected: 2,
      openAlerts: 2,
      resolvedAlerts: 0,
      avgPressureBar: 2.65,
      avgFlowRateLps: 61.5,
      estimatedWaterLossLiters: 1600,
    },
    status: 'published',
  });

  console.log('[Seed] Seeded water_leakage_db successfully.');
  console.log('[Seed] Login credentials:');
  console.log('  Admin:    admin@waternet.local / AdminPassword123!');
  console.log('  Engineer: engineer@waternet.local / EngineerPassword123!');
  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('[Seed] Error:', err);
  await disconnectDB();
  process.exit(1);
});
