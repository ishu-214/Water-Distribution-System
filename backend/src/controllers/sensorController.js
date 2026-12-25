const { SensorReading, Pipeline, LeakagePrediction, LeakageAlert, DistributionZone } = require('../models');
const { createCrudHandlers } = require('./crudFactory');
const { predictLeakage } = require('../services/mlService');
const { emitDataChange } = require('../services/syncEvents');
const { withSafeTransaction } = require('../utils/withTransaction');

const baseCrud = createCrudHandlers(SensorReading, {
  name: 'Sensor reading',
  resource: 'sensor-readings',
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
      const groupingMinutes = Number(process.env.ALERT_GROUPING_WINDOW_MINUTES || 15);
      const windowStart = new Date(Date.now() - groupingMinutes * 60 * 1000);
      const existingAlert = await LeakageAlert.findOne({
        $or: [
          { predictionId: prediction._id },
          ...(groupingMinutes > 0
            ? [
                {
                  pipelineId: pipeline._id,
                  status: { $in: ['open', 'acknowledged', 'investigating', 'verified'] },
                  createdAt: { $gte: windowStart },
                },
              ]
            : []),
        ],
      });
      if (!existingAlert) {
        alert = await LeakageAlert.create({
          predictionId: prediction._id,
          pipelineId: pipeline._id,
          zoneId: reading.zoneId,
          title: `${prediction.severity.toUpperCase()} Leakage Detected on ${pipeline.pipelineCode}`,
          message: `ML model detected ${prediction.leakageType} (${Math.round(prediction.leakProbability * 100)}% probability, est. loss ${prediction.estimatedLossLph} L/h) at sensor ${reading.sensorId}.`,
          severity: prediction.severity,
        });
      } else {
        alert = existingAlert;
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

    emitDataChange('sensor-readings', 'analyze', reading._id);
    res.status(201).json({ reading, prediction, alert });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    const reading = await SensorReading.findById(req.params.id);
    if (!reading) return res.status(404).json({ error: 'Sensor reading not found' });

    await withSafeTransaction(async (session) => {
      const opts = session ? { session } : undefined;
      if (reading.isDemoData) {
        const preds = await LeakagePrediction.find({ sensorReadingId: reading._id, isDemoData: true }, '_id', opts);
        const predIds = preds.map((p) => p._id);
        if (predIds.length > 0) {
          await LeakageAlert.deleteMany({ predictionId: { $in: predIds }, isDemoData: true }, opts);
          await LeakagePrediction.deleteMany({ _id: { $in: predIds } }, opts);
        }
      }
      await SensorReading.findByIdAndDelete(reading._id, opts);
    });

    emitDataChange('sensor-readings', 'delete', reading._id);
    res.json({ message: 'Sensor reading deleted' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  ingestAndAnalyze,
  remove,
};
