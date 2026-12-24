const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Report title is required'],
      trim: true,
    },
    reportType: {
      type: String,
      enum: ['daily_summary', 'leakage_incident', 'zone_audit', 'ml_performance'],
      required: [true, 'Report type is required'],
    },
    zoneId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DistributionZone',
    },
    pipelineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pipeline',
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    periodStart: {
      type: Date,
      required: [true, 'Period start is required'],
    },
    periodEnd: {
      type: Date,
      required: [true, 'Period end is required'],
      validate: {
        validator(value) {
          return !this.periodStart || value >= this.periodStart;
        },
        message: 'periodEnd must be greater than or equal to periodStart',
      },
    },
    summary: {
      type: String,
      required: [true, 'Report summary is required'],
      trim: true,
    },
    metrics: {
      totalReadings: { type: Number, min: 0, default: 0 },
      leaksDetected: { type: Number, min: 0, default: 0 },
      openAlerts: { type: Number, min: 0, default: 0 },
      resolvedAlerts: { type: Number, min: 0, default: 0 },
      avgPressureBar: { type: Number, min: 0, default: 0 },
      avgFlowRateLps: { type: Number, min: 0, default: 0 },
      estimatedWaterLossLiters: { type: Number, min: 0, default: 0 },
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'published',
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
  },
  {
    collection: 'reports',
    timestamps: true,
  }
);

reportSchema.index({ reportType: 1, createdAt: -1 });
reportSchema.index({ generatedBy: 1 });

module.exports = mongoose.model('Report', reportSchema);
