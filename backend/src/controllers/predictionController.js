const { LeakagePrediction, SensorReading, Pipeline, LeakageAlert } = require('../models');
const { createCrudHandlers } = require('./crudFactory');
const { predictLeakage, checkMlHealth, retrainMlModel } = require('../services/mlService');
const { emitDataChange } = require('../services/syncEvents');
const { logAudit } = require('../services/auditService');
const { withSafeTransaction } = require('../utils/withTransaction');

const baseCrud = createCrudHandlers(LeakagePrediction, {
  name: 'Leakage prediction',
  resource: 'predictions',
  populate: 'pipelineId zoneId sensorReadingId',
  defaultSort: { predictedAt: -1 },
  filterFields: ['pipelineId', 'zoneId', 'leakDetected', 'severity'],
});

async function runPredictionForReading(req, res, next) {
  try {
    const reading = await SensorReading.findById(req.params.readingId);
    if (!reading) return res.status(404).json({ error: 'Sensor reading not found' });

    const pipeline = await Pipeline.findById(reading.pipelineId);
    if (!pipeline) return res.status(404).json({ error: 'Pipeline not found' });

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

    emitDataChange('predictions', 'create', prediction._id);
    res.status(201).json(prediction);
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    const prediction = await LeakagePrediction.findById(req.params.id);
    if (!prediction) return res.status(404).json({ error: 'Leakage prediction not found' });

    await withSafeTransaction(async (session) => {
      const opts = session ? { session } : undefined;
      if (prediction.isDemoData) {
        await LeakageAlert.deleteMany({ predictionId: prediction._id, isDemoData: true }, opts);
      }
      await LeakagePrediction.findByIdAndDelete(prediction._id, opts);
    });

    emitDataChange('predictions', 'delete', prediction._id);
    res.json({ message: 'Leakage prediction deleted' });
  } catch (err) {
    next(err);
  }
}

async function getEvaluationMetrics(req, res, next) {
  try {
    const [totalPredictions, leakPredictions, labelledAlerts, mlHealth] = await Promise.all([
      LeakagePrediction.countDocuments(),
      LeakagePrediction.countDocuments({ leakDetected: true }),
      LeakageAlert.find({ status: { $in: ['verified', 'false_positive', 'resolved'] } }).select('status'),
      checkMlHealth().catch(() => null),
    ]);

    const truePositives = labelledAlerts.filter((a) => a.status === 'verified' || a.status === 'resolved').length;
    const falsePositives = labelledAlerts.filter((a) => a.status === 'false_positive').length;
    const labelledTotal = truePositives + falsePositives;
    const precision = labelledTotal > 0 ? Number((truePositives / labelledTotal).toFixed(4)) : null;

    res.json({
      totalPredictions,
      leakPredictions,
      normalPredictions: totalPredictions - leakPredictions,
      labelledOutcomes: {
        sufficientData: labelledTotal > 0,
        labelledTotal,
        truePositives,
        falsePositives,
        precision,
      },
      mlService: mlHealth,
    });
  } catch (err) {
    next(err);
  }
}

async function recordOutcome(req, res, next) {
  try {
    const { actualOutcome, outcomeNotes } = req.body || {};
    if (!['confirmed_leak', 'false_alarm', 'pending'].includes(actualOutcome)) {
      return res.status(400).json({ error: 'actualOutcome must be confirmed_leak, false_alarm, or pending' });
    }

    const existing = await LeakagePrediction.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leakage prediction not found' });

    const updated = await LeakagePrediction.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          actualOutcome,
          outcomeNotes: typeof outcomeNotes === 'string' ? outcomeNotes.trim() : existing.outcomeNotes,
          outcomeRecordedBy: req.user._id,
          outcomeRecordedAt: new Date(),
        },
      },
      { new: true, runValidators: true }
    ).populate('pipelineId zoneId sensorReadingId');

    await logAudit({
      req,
      action: 'record_prediction_outcome',
      module: 'predictions',
      recordId: updated._id,
      previousState: { actualOutcome: existing.actualOutcome },
      newState: { actualOutcome: updated.actualOutcome },
    });
    emitDataChange('predictions', 'update', updated._id);
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

async function triggerRetrain(req, res, next) {
  try {
    const result = await retrainMlModel();
    await logAudit({
      req,
      action: 'retrain_ml_model',
      module: 'predictions',
      newState: result,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  ...baseCrud,
  runPredictionForReading,
  remove,
  getEvaluationMetrics,
  recordOutcome,
  triggerRetrain,
};
