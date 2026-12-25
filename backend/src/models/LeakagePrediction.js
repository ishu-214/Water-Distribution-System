const mongoose = require('mongoose');

const leakagePredictionSchema = new mongoose.Schema(
  {
    sensorReadingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SensorReading',
      required: [true, 'Sensor reading reference is required'],
      index: true,
    },
    pipelineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pipeline',
      required: [true, 'Pipeline reference is required'],
      index: true,
    },
    zoneId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DistributionZone',
      required: [true, 'Zone reference is required'],
      index: true,
    },
    leakDetected: {
      type: Boolean,
      required: true,
    },
    leakProbability: {
      type: Number,
      required: true,
      min: [0, 'Probability must be between 0 and 1'],
      max: [1, 'Probability must be between 0 and 1'],
    },
    severity: {
      type: String,
      enum: ['none', 'low', 'medium', 'high', 'critical'],
      required: true,
    },
    leakageType: {
      type: String,
      enum: ['no_leak', 'pinhole', 'joint_leak', 'crack', 'burst'],
      default: 'no_leak',
    },
    estimatedLossLph: {
      type: Number,
      min: [0, 'Estimated loss cannot be negative'],
      default: 0,
    },
    modelName: {
      type: String,
      required: true,
      default: 'RandomForestClassifier',
    },
    modelVersion: {
      type: String,
      default: '1.0.0',
    },
    featureSnapshot: {
      type: mongoose.Schema.Types.Mixed,
    },
    predictedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    actualOutcome: {
      type: String,
      enum: ['pending', 'confirmed_leak', 'false_alarm'],
      default: 'pending',
    },
    outcomeNotes: {
      type: String,
      trim: true,
    },
    outcomeRecordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    outcomeRecordedAt: {
      type: Date,
    },
    isDemoData: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['user', 'seed_demo', 'live_demo'],
      default: 'user',
      index: true,
    },
    simulationScenario: {
      type: String,
      enum: ['normal', 'leakage', 'auto', null],
      default: null,
    },
  },
  {
    collection: 'leakage_predictions',
    timestamps: true,
  }
);

leakagePredictionSchema.index({ pipelineId: 1, predictedAt: -1 });
leakagePredictionSchema.index({ leakDetected: 1, severity: 1 });

module.exports = mongoose.model('LeakagePrediction', leakagePredictionSchema);
