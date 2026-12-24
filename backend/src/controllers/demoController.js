const {
  Pipeline,
  DistributionZone,
  SensorReading,
  LeakagePrediction,
  LeakageAlert,
  Report,
} = require('../models');
const { predictLeakage } = require('../services/mlService');
const { emitDataChange } = require('../services/syncEvents');

function randBetween(min, max, decimals = 2) {
  const val = min + Math.random() * (max - min);
  return Number(val.toFixed(decimals));
}

function generateTelemetryForScenario(pipeline, scenario) {
  const maxP = pipeline.maxPressureBar || 6.0;
  const resolvedScenario =
    scenario === 'normal' || scenario === 'leakage'
      ? scenario
      : Math.random() < 0.55
        ? 'normal'
        : 'leakage';

  if (resolvedScenario === 'normal') {
    return {
      scenario: 'normal',
      pressureBar: randBetween(0.70 * maxP, 0.92 * maxP, 2),
      flowRateLps: randBetween(18.0, 38.0, 1),
      acousticDb: randBetween(20.0, 36.0, 1),
      temperatureC: randBetween(19.0, 23.0, 1),
      turbidityNtu: randBetween(0.15, 0.65, 2),
    };
  }

  return {
    scenario: 'leakage',
    pressureBar: randBetween(0.20 * maxP, 0.52 * maxP, 2),
    flowRateLps: randBetween(62.0, 115.0, 1),
    acousticDb: randBetween(70.0, 108.0, 1),
    temperatureC: randBetween(21.0, 25.0, 1),
    turbidityNtu: randBetween(1.3, 4.2, 2),
  };
}

async function simulateReading(req, res, next) {
  try {
    const { pipelineId, scenario = 'auto' } = req.body || {};

    let pipeline;
    if (pipelineId) {
      pipeline = await Pipeline.findById(pipelineId);
      if (!pipeline) {
        return res.status(404).json({ error: 'Selected pipeline not found' });
      }
    } else {
      const pipelines = await Pipeline.find().sort({ pipelineCode: 1 });
      if (pipelines.length === 0) {
        return res.status(400).json({ error: 'No pipelines available for simulation' });
      }
      pipeline = pipelines[Math.floor(Math.random() * pipelines.length)];
    }

    const telemetry = generateTelemetryForScenario(pipeline, scenario);
    const sensorId = `SIM-${pipeline.pipelineCode}`;

    const reading = await SensorReading.create({
      pipelineId: pipeline._id,
      zoneId: pipeline.zoneId,
      sensorId,
      pressureBar: telemetry.pressureBar,
      flowRateLps: telemetry.flowRateLps,
      acousticDb: telemetry.acousticDb,
      temperatureC: telemetry.temperatureC,
      turbidityNtu: telemetry.turbidityNtu,
      recordedAt: new Date(),
      recordedBy: req.user?._id,
      isDemoData: true,
      source: 'live_demo',
      simulationScenario: telemetry.scenario,
      mlStatus: 'completed',
    });

    const features = {
      pressure_bar: reading.pressureBar,
      flow_rate_lps: reading.flowRateLps,
      acoustic_db: reading.acousticDb,
      temperature_c: reading.temperatureC,
      turbidity_ntu: reading.turbidityNtu,
      pipe_diameter_mm: pipeline.diameterMm,
      pipe_age_years: Math.max(0, new Date().getFullYear() - pipeline.installYear),
      max_pressure_bar: pipeline.maxPressureBar,
    };

    const mlResult = await predictLeakage(features);

    const prediction = await LeakagePrediction.create({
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
      source: 'live_demo',
      simulationScenario: telemetry.scenario,
    });

    let alert = null;
    if (prediction.leakDetected && prediction.severity !== 'none') {
      const existingAlert = await LeakageAlert.exists({ predictionId: prediction._id });
      if (!existingAlert) {
        alert = await LeakageAlert.create({
          predictionId: prediction._id,
          pipelineId: pipeline._id,
          zoneId: reading.zoneId,
          title: `${prediction.severity.toUpperCase()} Leakage Detected on ${pipeline.pipelineCode}`,
          message: `ML model detected ${prediction.leakageType} (${Math.round(prediction.leakProbability * 100)}% probability, est. loss ${prediction.estimatedLossLph} L/h) at sensor ${reading.sensorId}.`,
          severity: prediction.severity,
          status: 'open',
          isDemoData: true,
          source: 'live_demo',
          simulationScenario: telemetry.scenario,
        });
      }

      await Pipeline.findByIdAndUpdate(pipeline._id, { status: 'leak_suspected' });
      if (prediction.severity === 'high' || prediction.severity === 'critical') {
        await DistributionZone.findByIdAndUpdate(reading.zoneId, {
          status: prediction.severity === 'critical' ? 'critical' : 'warning',
        });
      }
    } else {
      await Pipeline.findByIdAndUpdate(pipeline._id, { status: 'active' });
    }

    const populatedReading = await SensorReading.findById(reading._id).populate('pipelineId zoneId');
    const populatedPrediction = await LeakagePrediction.findById(prediction._id).populate('pipelineId zoneId');

    emitDataChange('demo', 'simulate', prediction._id);
    res.status(201).json({
      scenario: telemetry.scenario,
      reading: populatedReading,
      prediction: populatedPrediction,
      alert,
    });
  } catch (err) {
    next(err);
  }
}

async function getSimulationActivity(req, res, next) {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);
    const predictions = await LeakagePrediction.find({ isDemoData: true })
      .sort({ predictedAt: -1 })
      .limit(limit)
      .populate('pipelineId zoneId sensorReadingId');
    res.json(predictions);
  } catch (err) {
    next(err);
  }
}

async function deleteAllDemoData(req, res, next) {
  try {
    const demoFilter = {
      $or: [{ isDemoData: true }, { source: { $in: ['seed_demo', 'live_demo'] } }],
    };

    const [alertsRes, predsRes, readingsRes, pipesRes, zonesRes, reportsRes] = await Promise.all([
      LeakageAlert.deleteMany(demoFilter),
      LeakagePrediction.deleteMany(demoFilter),
      SensorReading.deleteMany(demoFilter),
      Pipeline.deleteMany(demoFilter),
      DistributionZone.deleteMany(demoFilter),
      Report.deleteMany(demoFilter),
    ]);

    const deleted = {
      zones: zonesRes.deletedCount || 0,
      pipelines: pipesRes.deletedCount || 0,
      readings: readingsRes.deletedCount || 0,
      predictions: predsRes.deletedCount || 0,
      alerts: alertsRes.deletedCount || 0,
      reports: reportsRes.deletedCount || 0,
    };
    const total = Object.values(deleted).reduce((sum, n) => sum + n, 0);

    emitDataChange('demo', 'delete_all');
    res.json({
      message: `Deleted ${total} system-generated demo record(s). User accounts and user-created records were preserved.`,
      deleted: { ...deleted, total },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { simulateReading, getSimulationActivity, deleteAllDemoData };
