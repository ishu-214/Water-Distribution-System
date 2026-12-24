const { SensorReading, Pipeline, LeakagePrediction, LeakageAlert, DistributionZone } = require('../models');
const { createCrudHandlers } = require('./crudFactory');
const { predictLeakage } = require('../services/mlService');

const baseCrud = createCrudHandlers(SensorReading, {
  name: 'Sensor reading',
  populate: 'pipelineId zoneId',
  defaultSort: { recordedAt: -1 },
  filterFields: ['pipelineId', 'zoneId', 'sensorId'],
});

async function ingestAndAnalyze(req, res, next) {
  try {
    const pipeline = await Pipeline.findById(req.body.pipelineId);
    if (!pipeline) {
      return res.status(404).json({ error: 'Pipeline not found' });
    }

    const reading = await SensorReading.create({
      ...req.body,
      zoneId: req.body.zoneId || pipeline.zoneId,
      recordedBy: req.user?._id,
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
    });

    let alert = null;
    if (prediction.leakDetected && prediction.severity !== 'none') {
      alert = await LeakageAlert.create({
        predictionId: prediction._id,
        pipelineId: pipeline._id,
        zoneId: reading.zoneId,
        title: `${prediction.severity.toUpperCase()} Leakage Detected on ${pipeline.pipelineCode}`,
        message: `ML model detected ${prediction.leakageType} (${Math.round(prediction.leakProbability * 100)}% probability, est. loss ${prediction.estimatedLossLph} L/h) at sensor ${reading.sensorId}.`,
        severity: prediction.severity,
      });

      if (prediction.severity === 'high' || prediction.severity === 'critical') {
        await Pipeline.findByIdAndUpdate(pipeline._id, { status: 'leak_suspected' });
        await DistributionZone.findByIdAndUpdate(reading.zoneId, {
          status: prediction.severity === 'critical' ? 'critical' : 'warning',
        });
      }
    }

    res.status(201).json({ reading, prediction, alert });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  ingestAndAnalyze,
};
