require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const {
  User,
  DistributionZone,
  Pipeline,
  Sensor,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  Report,
} = require('../models');
const { predictLeakage } = require('../services/mlService');

const DEMO_ZONES = [
  { zoneCode: 'ZONE-01', name: 'North Industrial Sector', district: 'North District', populationServed: 48000, areaSqKm: 14.5, targetPressureBar: 4.2, status: 'warning' },
  { zoneCode: 'ZONE-02', name: 'Central Municipal Grid', district: 'Central District', populationServed: 112000, areaSqKm: 22.0, targetPressureBar: 3.8, status: 'normal' },
  { zoneCode: 'ZONE-03', name: 'South Residential Valley', district: 'South District', populationServed: 64500, areaSqKm: 18.2, targetPressureBar: 3.5, status: 'critical' },
  { zoneCode: 'ZONE-04', name: 'East Commercial Corridor', district: 'East District', populationServed: 83000, areaSqKm: 16.4, targetPressureBar: 4.0, status: 'normal' },
  { zoneCode: 'ZONE-05', name: 'West Harbour Terminal', district: 'West District', populationServed: 29500, areaSqKm: 11.8, targetPressureBar: 4.5, status: 'warning' },
  { zoneCode: 'ZONE-06', name: 'Highland Reservoir Ring', district: 'North District', populationServed: 37200, areaSqKm: 19.0, targetPressureBar: 3.6, status: 'normal' },
  { zoneCode: 'ZONE-07', name: 'University Tech Park', district: 'Central District', populationServed: 54000, areaSqKm: 9.6, targetPressureBar: 3.9, status: 'normal' },
  { zoneCode: 'ZONE-08', name: 'Riverside Treatment Loop', district: 'East District', populationServed: 41800, areaSqKm: 13.1, targetPressureBar: 4.1, status: 'warning' },
  { zoneCode: 'ZONE-09', name: 'Old Town Heritage Grid', district: 'South District', populationServed: 76000, areaSqKm: 12.7, targetPressureBar: 3.2, status: 'critical' },
  { zoneCode: 'ZONE-10', name: 'Suburban Expansion East', district: 'East District', populationServed: 59000, areaSqKm: 24.3, targetPressureBar: 3.7, status: 'normal' },
];

const DEMO_PIPELINES_TEMPLATE = [
  { pipelineCode: 'PIPE-01', name: 'North Trunk Main A', material: 'ductile_iron', diameterMm: 450, lengthMeters: 2400, installYear: 2012, maxPressureBar: 6.5, status: 'leak_suspected', lat: 12.9716, lng: 77.5946 },
  { pipelineCode: 'PIPE-02', name: 'Central Feeder B', material: 'hdpe', diameterMm: 300, lengthMeters: 1650, installYear: 2019, maxPressureBar: 5.5, status: 'active', lat: 12.9611, lng: 77.5842 },
  { pipelineCode: 'PIPE-03', name: 'South Sub-Main C', material: 'cast_iron', diameterMm: 250, lengthMeters: 1920, installYear: 1998, maxPressureBar: 5.0, status: 'leak_suspected', lat: 12.9352, lng: 77.6245 },
  { pipelineCode: 'PIPE-04', name: 'East Commercial Arterial', material: 'steel', diameterMm: 500, lengthMeters: 3100, installYear: 2016, maxPressureBar: 7.0, status: 'active', lat: 12.9821, lng: 77.6412 },
  { pipelineCode: 'PIPE-05', name: 'Harbour Intake Line', material: 'ductile_iron', diameterMm: 400, lengthMeters: 2150, installYear: 2008, maxPressureBar: 6.2, status: 'leak_suspected', lat: 12.9512, lng: 77.5411 },
  { pipelineCode: 'PIPE-06', name: 'Highland Gravity Feed', material: 'pvc', diameterMm: 200, lengthMeters: 1400, installYear: 2021, maxPressureBar: 5.2, status: 'active', lat: 13.0124, lng: 77.5712 },
  { pipelineCode: 'PIPE-07', name: 'Tech Park Distribution', material: 'hdpe', diameterMm: 300, lengthMeters: 1780, installYear: 2020, maxPressureBar: 5.8, status: 'active', lat: 12.9911, lng: 77.6119 },
  { pipelineCode: 'PIPE-08', name: 'Riverside Cross-Main', material: 'ductile_iron', diameterMm: 350, lengthMeters: 2260, installYear: 2010, maxPressureBar: 6.0, status: 'leak_suspected', lat: 12.9441, lng: 77.6512 },
  { pipelineCode: 'PIPE-09', name: 'Old Town Cast Conduit', material: 'cast_iron', diameterMm: 225, lengthMeters: 1550, installYear: 1994, maxPressureBar: 4.8, status: 'leak_suspected', lat: 12.9288, lng: 77.6012 },
  { pipelineCode: 'PIPE-10', name: 'Suburban Ring Main', material: 'hdpe', diameterMm: 320, lengthMeters: 2890, installYear: 2022, maxPressureBar: 6.0, status: 'active', lat: 12.9685, lng: 77.6820 },
];

// Realistic telemetry profiles: normal operations + pinhole, joint_leak, crack, and burst signatures
const DEMO_READINGS_TEMPLATE = [
  { sensorId: 'SENS-01', pressureBar: 3.10, flowRateLps: 66.0, acousticDb: 74.5, temperatureC: 22.0, turbidityNtu: 1.5, offsetMin: 180 },
  { sensorId: 'SENS-02', pressureBar: 4.55, flowRateLps: 26.5, acousticDb: 27.0, temperatureC: 20.5, turbidityNtu: 0.3, offsetMin: 160 },
  { sensorId: 'SENS-03', pressureBar: 1.15, flowRateLps: 108.0, acousticDb: 99.5, temperatureC: 23.2, turbidityNtu: 3.6, offsetMin: 140 },
  { sensorId: 'SENS-04', pressureBar: 5.60, flowRateLps: 29.0, acousticDb: 29.5, temperatureC: 21.0, turbidityNtu: 0.4, offsetMin: 120 },
  { sensorId: 'SENS-05', pressureBar: 3.70, flowRateLps: 45.0, acousticDb: 56.5, temperatureC: 21.8, turbidityNtu: 1.0, offsetMin: 100 },
  { sensorId: 'SENS-06', pressureBar: 4.25, flowRateLps: 24.0, acousticDb: 25.0, temperatureC: 19.8, turbidityNtu: 0.3, offsetMin: 80 },
  { sensorId: 'SENS-07', pressureBar: 4.70, flowRateLps: 30.2, acousticDb: 31.0, temperatureC: 20.9, turbidityNtu: 0.5, offsetMin: 60 },
  { sensorId: 'SENS-08', pressureBar: 2.35, flowRateLps: 81.0, acousticDb: 85.0, temperatureC: 22.4, turbidityNtu: 2.3, offsetMin: 40 },
  { sensorId: 'SENS-09', pressureBar: 0.95, flowRateLps: 115.0, acousticDb: 104.0, temperatureC: 23.8, turbidityNtu: 4.1, offsetMin: 20 },
  { sensorId: 'SENS-10', pressureBar: 4.95, flowRateLps: 28.4, acousticDb: 26.5, temperatureC: 20.2, turbidityNtu: 0.3, offsetMin: 10 },
];

const DEMO_REPORT_TYPES = [
  'daily_summary',
  'leakage_incident',
  'zone_audit',
  'ml_performance',
  'daily_summary',
  'leakage_incident',
  'zone_audit',
  'ml_performance',
  'daily_summary',
  'zone_audit',
];

function buildFeatures(reading, pipeline) {
  return {
    pressure_bar: reading.pressureBar,
    flow_rate_lps: reading.flowRateLps,
    acoustic_db: reading.acousticDb,
    temperature_c: reading.temperatureC,
    turbidity_ntu: reading.turbidityNtu,
    pipe_diameter_mm: pipeline.diameterMm,
    pipe_age_years: Math.max(0, new Date().getFullYear() - pipeline.installYear),
    max_pressure_bar: pipeline.maxPressureBar,
  };
}

/**
 * Idempotently initialize realistic demo data across all 6 domain collections.
 * Never creates demo users and never overwrites or deletes user-created records.
 */
async function ensureDemoData() {
  const summary = {
    zonesInserted: 0,
    pipelinesInserted: 0,
    readingsInserted: 0,
    predictionsInserted: 0,
    alertsInserted: 0,
    reportsInserted: 0,
    mlAvailable: true,
  };

  // 1. Distribution Zones
  if ((await DistributionZone.countDocuments()) === 0) {
    const insertedZones = await DistributionZone.insertMany(
      DEMO_ZONES.map((z) => ({ ...z, isDemoData: true, source: 'seed_demo' }))
    );
    summary.zonesInserted = insertedZones.length;
  }
  const zones = await DistributionZone.find().sort({ zoneCode: 1 });
  if (zones.length === 0) return summary;

  // 2. Pipelines (each referencing an existing DistributionZone ObjectId)
  if ((await Pipeline.countDocuments()) === 0) {
    const pipelineDocs = DEMO_PIPELINES_TEMPLATE.map((p, idx) => {
      const zone = zones[idx % zones.length];
      return {
        pipelineCode: p.pipelineCode,
        name: p.name,
        zoneId: zone._id,
        material: p.material,
        diameterMm: p.diameterMm,
        lengthMeters: p.lengthMeters,
        installYear: p.installYear,
        maxPressureBar: p.maxPressureBar,
        status: p.status,
        location: {
          startLat: p.lat,
          startLng: p.lng,
          endLat: Number((p.lat + 0.0085).toFixed(4)),
          endLng: Number((p.lng + 0.0092).toFixed(4)),
        },
        isDemoData: true,
        source: 'seed_demo',
      };
    });
    const insertedPipelines = await Pipeline.insertMany(pipelineDocs);
    summary.pipelinesInserted = insertedPipelines.length;
  }
  const pipelines = await Pipeline.find().sort({ pipelineCode: 1 });
  if (pipelines.length === 0) return summary;

  // 2b. Sensors (10 registered sensors linked to the 10 pipelines & zones)
  if ((await Sensor.countDocuments()) === 0) {
    const sensorDocs = DEMO_READINGS_TEMPLATE.map((r, idx) => {
      const pipeline = pipelines[idx % pipelines.length];
      return {
        sensorCode: r.sensorId,
        name: `${pipeline.name} Sensor`,
        pipelineId: pipeline._id,
        zoneId: pipeline.zoneId,
        status: idx % 5 === 2 ? 'warning' : 'online',
        connectivity: 'connected',
        batteryLevel: 82 + (idx % 16),
        lastCommunicationAt: new Date(Date.now() - r.offsetMin * 60 * 1000),
        maintenanceRequired: idx % 5 === 2,
        location: pipeline.location
          ? { lat: pipeline.location.startLat, lng: pipeline.location.startLng }
          : undefined,
        healthHistory: [{ status: 'online', batteryLevel: 95, note: 'Initialized demo sensor' }],
        isDemoData: true,
        source: 'seed_demo',
      };
    });
    await Sensor.insertMany(sensorDocs);
  }

  // 3. Sensor Readings (each referencing an existing Pipeline & Zone ObjectId)
  if ((await SensorReading.countDocuments()) === 0) {
    const now = Date.now();
    const readingDocs = DEMO_READINGS_TEMPLATE.map((r, idx) => {
      const pipeline = pipelines[idx % pipelines.length];
      return {
        pipelineId: pipeline._id,
        zoneId: pipeline.zoneId,
        sensorId: r.sensorId,
        pressureBar: r.pressureBar,
        flowRateLps: r.flowRateLps,
        acousticDb: r.acousticDb,
        temperatureC: r.temperatureC,
        turbidityNtu: r.turbidityNtu,
        recordedAt: new Date(now - r.offsetMin * 60 * 1000),
        isDemoData: true,
        source: 'seed_demo',
        mlStatus: 'pending',
      };
    });
    const insertedReadings = await SensorReading.insertMany(readingDocs);
    summary.readingsInserted = insertedReadings.length;
  }

  // 4. Leakage Predictions — call the actual Flask ML service for any demo reading missing a prediction
  const demoReadings = await SensorReading.find({ isDemoData: true }).sort({ recordedAt: 1 });
  const pipelineMap = new Map(pipelines.map((p) => [p._id.toString(), p]));
  const existingPreds = await LeakagePrediction.find({
    sensorReadingId: { $in: demoReadings.map((r) => r._id) },
  }).select('sensorReadingId');
  const predictedReadingIds = new Set(existingPreds.map((p) => p.sensorReadingId.toString()));

  for (const reading of demoReadings) {
    if (predictedReadingIds.has(reading._id.toString())) continue;
    const pipeline = pipelineMap.get(reading.pipelineId.toString());
    if (!pipeline) continue;

    const features = buildFeatures(reading, pipeline);
    try {
      const mlResult = await predictLeakage(features);
      await LeakagePrediction.create({
        sensorReadingId: reading._id,
        pipelineId: pipeline._id,
        zoneId: reading.zoneId,
        leakDetected: Boolean(mlResult.leak_detected),
        leakProbability: mlResult.leak_probability,
        severity: mlResult.severity,
        leakageType: mlResult.leakage_type || 'no_leak',
        estimatedLossLph: mlResult.estimated_loss_lph || 0,
        modelName: mlResult.model_name || 'RandomForestClassifier',
        modelVersion: mlResult.model_version || '1.0.0',
        featureSnapshot: features,
        predictedAt: new Date(),
        isDemoData: true,
        source: 'seed_demo',
      });
      await SensorReading.findByIdAndUpdate(reading._id, { mlStatus: 'completed' });
      await Pipeline.findByIdAndUpdate(pipeline._id, {
        status: mlResult.leak_detected ? 'leak_suspected' : 'active',
      });
      summary.predictionsInserted += 1;
    } catch (err) {
      summary.mlAvailable = false;
      console.warn(`[Seed] ML service unavailable (${err.message}); missing predictions will be completed on next startup.`);
      break;
    }
  }

  // 5. Leakage Alerts — generated strictly from actual ML predictions where leakDetected === true
  const demoLeakPredictions = await LeakagePrediction.find({
    isDemoData: true,
    leakDetected: true,
    severity: { $ne: 'none' },
  }).sort({ predictedAt: 1 });

  const existingAlerts = await LeakageAlert.find({
    predictionId: { $in: demoLeakPredictions.map((p) => p._id) },
  }).select('predictionId');
  const alertedPredIds = new Set(existingAlerts.map((a) => a.predictionId.toString()));
  const readingMap = new Map(demoReadings.map((r) => [r._id.toString(), r]));

  for (const pred of demoLeakPredictions) {
    if (alertedPredIds.has(pred._id.toString())) continue;
    const pipeline = pipelineMap.get(pred.pipelineId.toString());
    const reading = readingMap.get(pred.sensorReadingId.toString());
    if (!pipeline) continue;

    await LeakageAlert.create({
      predictionId: pred._id,
      pipelineId: pipeline._id,
      zoneId: pred.zoneId,
      title: `${pred.severity.toUpperCase()} Leakage Detected on ${pipeline.pipelineCode}`,
      message: `Scikit-learn detected ${pred.leakageType} (${Math.round(pred.leakProbability * 100)}% probability, est. loss ${pred.estimatedLossLph} L/h) at sensor ${reading?.sensorId || 'N/A'}.`,
      severity: pred.severity,
      status: 'open',
      isDemoData: true,
      source: 'seed_demo',
    });
    summary.alertsInserted += 1;
  }

  // 6. Reports (system-generated reports without generatedBy user ID)
  if ((await Report.countDocuments()) === 0) {
    const now = Date.now();
    const totalReadingsCount = await SensorReading.countDocuments();
    const leaksCount = await LeakagePrediction.countDocuments({ leakDetected: true });
    const openAlertsCount = await LeakageAlert.countDocuments({ status: { $in: ['open', 'acknowledged', 'investigating'] } });

    const reportDocs = DEMO_REPORT_TYPES.map((reportType, idx) => {
      const zone = zones[idx % zones.length];
      const pipeline = pipelines[idx % pipelines.length];
      const periodEnd = new Date(now - idx * 24 * 3600 * 1000);
      const periodStart = new Date(periodEnd.getTime() - 24 * 3600 * 1000);

      return {
        title: `${zone.name} — ${reportType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())} #${idx + 1}`,
        reportType,
        zoneId: zone._id,
        pipelineId: pipeline._id,
        periodStart,
        periodEnd,
        summary: `Automated telemetry & ML audit for ${zone.zoneCode} (${pipeline.pipelineCode}).`,
        metrics: {
          totalReadings: totalReadingsCount,
          leaksDetected: leaksCount,
          openAlerts: openAlertsCount,
          resolvedAlerts: 0,
          avgPressureBar: Number((3.2 + (idx % 4) * 0.35).toFixed(2)),
          avgFlowRateLps: Number((42.5 + (idx % 5) * 8.4).toFixed(1)),
          estimatedWaterLossLiters: leaksCount * 350,
        },
        status: 'published',
        isDemoData: true,
        source: 'seed_demo',
      };
    });

    const insertedReports = await Report.insertMany(reportDocs);
    summary.reportsInserted = insertedReports.length;
  }

  console.log('[Seed] Initialization summary:', JSON.stringify(summary));
  return summary;
}

/**
 * Safely reset only system-generated demo records (isDemoData: true or source in seed_demo/live_demo).
 * Never deletes users or user-created domain records.
 */
async function resetDemoData() {
  const demoFilter = {
    $or: [{ isDemoData: true }, { source: { $in: ['seed_demo', 'live_demo'] } }],
  };

  const [reportsRes, alertsRes, predsRes, readingsRes, pipesRes, zonesRes] = await Promise.all([
    Report.deleteMany(demoFilter),
    LeakageAlert.deleteMany(demoFilter),
    LeakagePrediction.deleteMany(demoFilter),
    SensorReading.deleteMany(demoFilter),
    Pipeline.deleteMany(demoFilter),
    DistributionZone.deleteMany(demoFilter),
  ]);

  console.log(
    '[Seed] Reset removed demo records:',
    JSON.stringify({
      zones: zonesRes.deletedCount,
      pipelines: pipesRes.deletedCount,
      readings: readingsRes.deletedCount,
      predictions: predsRes.deletedCount,
      alerts: alertsRes.deletedCount,
      reports: reportsRes.deletedCount,
    })
  );

  return ensureDemoData();
}

/**
 * Idempotently seed the 3 default internal staff/admin accounts for development.
 * Never seeds Citizen accounts and never runs in production.
 */
async function seedDefaultUsers() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Default account seeding is disabled in production (NODE_ENV=production).');
  }

  const requiredEnv = [
    ['SEED_ADMIN_PASSWORD', 'Administrator'],
    ['SEED_OPERATOR_PASSWORD', 'Network Operator'],
    ['SEED_TECHNICIAN_PASSWORD', 'Maintenance Technician'],
  ];
  const missing = requiredEnv.filter(([key]) => !process.env[key] || String(process.env[key]).trim().length < 8);
  if (missing.length > 0) {
    throw new Error(
      `Missing or invalid seed password environment variables (min 8 chars): ${missing.map(([k]) => k).join(', ')}`
    );
  }

  const defaults = [
    {
      label: 'Administrator',
      username: 'admin',
      name: 'System Administrator',
      email: 'admin@leakvision.com',
      password: process.env.SEED_ADMIN_PASSWORD,
      role: 'admin',
      department: 'System Administration',
    },
    {
      label: 'Network Operator',
      username: 'operator',
      name: 'Network Operator',
      email: 'operator@leakvision.com',
      password: process.env.SEED_OPERATOR_PASSWORD,
      role: 'operator',
      department: 'Water Operations',
    },
    {
      label: 'Maintenance Technician',
      username: 'technician',
      name: 'Maintenance Technician',
      email: 'technician@leakvision.com',
      password: process.env.SEED_TECHNICIAN_PASSWORD,
      role: 'technician',
      department: 'Field Maintenance',
    },
  ];

  const results = {};
  for (const acct of defaults) {
    const exists = await User.exists({ email: acct.email });
    if (exists) {
      console.log(`${acct.label}: Skipped`);
      results[acct.role] = 'Skipped';
    } else {
      const user = new User({
        username: acct.username,
        name: acct.name,
        email: acct.email,
        password: acct.password,
        role: acct.role,
        department: acct.department,
        isActive: true,
      });
      await user.save();
      console.log(`${acct.label}: Created`);
      results[acct.role] = 'Created';
    }
  }
  console.log('Citizen: Not seeded.');
  results.citizen = 'Not seeded';
  return results;
}

if (require.main === module) {
  const shouldReset = process.argv.includes('--reset');
  connectDB()
    .then(async () => {
      await (shouldReset ? resetDemoData() : ensureDemoData());
      if (process.env.NODE_ENV !== 'production') {
        await seedDefaultUsers();
      } else {
        console.log('[Seed] Skipping default user seeding in production.');
      }
    })
    .then(() => disconnectDB())
    .catch(async (err) => {
      console.error('[Seed] Error:', err.message || err);
      await disconnectDB();
      process.exit(1);
    });
}

module.exports = { ensureDemoData, resetDemoData, seedDefaultUsers };
