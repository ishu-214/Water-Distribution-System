const mongoose = require('mongoose');

const leakageAlertSchema = new mongoose.Schema(
  {
    predictionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeakagePrediction',
      required: [true, 'Prediction reference is required'],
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
    title: {
      type: String,
      required: [true, 'Alert title is required'],
      trim: true,
    },
    message: {
      type: String,
      required: [true, 'Alert message is required'],
      trim: true,
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      required: true,
    },
    status: {
      type: String,
      enum: ['open', 'acknowledged', 'investigating', 'verified', 'resolved', 'false_positive'],
      default: 'open',
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    acknowledgedAt: {
      type: Date,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    verifiedAt: {
      type: Date,
    },
    investigationNotes: {
      type: String,
      trim: true,
    },
    falseAlarmReason: {
      type: String,
      trim: true,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    resolvedAt: {
      type: Date,
    },
    resolutionNotes: {
      type: String,
      trim: true,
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
    history: [
      {
        status: String,
        note: String,
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    collection: 'leakage_alerts',
    timestamps: true,
  }
);

leakageAlertSchema.index({ status: 1, severity: 1, createdAt: -1 });
leakageAlertSchema.index({ pipelineId: 1, status: 1 });

module.exports = mongoose.model('LeakageAlert', leakageAlertSchema);
