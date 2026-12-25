const mongoose = require('mongoose');

const sensorReadingSchema = new mongoose.Schema(
  {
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
    sensorId: {
      type: String,
      required: [true, 'Sensor ID is required'],
      trim: true,
    },
    pressureBar: {
      type: Number,
      required: [true, 'Pressure (bar) is required'],
      min: [0, 'Pressure cannot be negative'],
      max: [30, 'Pressure cannot exceed 30 bar'],
    },
    flowRateLps: {
      type: Number,
      required: [true, 'Flow rate (L/s) is required'],
      min: [0, 'Flow rate cannot be negative'],
      max: [10000, 'Flow rate cannot exceed 10000 L/s'],
    },
    acousticDb: {
      type: Number,
      required: [true, 'Acoustic level (dB) is required'],
      min: [0, 'Acoustic level cannot be negative'],
      max: [150, 'Acoustic level cannot exceed 150 dB'],
    },
    temperatureC: {
      type: Number,
      required: [true, 'Temperature (°C) is required'],
      min: [-20, 'Temperature cannot be below -20 °C'],
      max: [80, 'Temperature cannot exceed 80 °C'],
      default: 20,
    },
    turbidityNtu: {
      type: Number,
      min: [0, 'Turbidity cannot be negative'],
      max: [1000, 'Turbidity cannot exceed 1000 NTU'],
      default: 0.5,
    },
    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    isDemoData: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['user', 'iot_real', 'csv_import', 'seed_demo', 'live_demo'],
      default: 'user',
      index: true,
    },
    importBatchId: {
      type: String,
      trim: true,
      index: true,
    },
    simulationScenario: {
      type: String,
      enum: ['normal', 'leakage', 'auto', null],
      default: null,
    },
    mlStatus: {
      type: String,
      enum: ['pending', 'completed'],
      default: 'completed',
      index: true,
    },
  },
  {
    collection: 'sensor_readings',
    timestamps: true,
  }
);

sensorReadingSchema.index({ pipelineId: 1, recordedAt: -1 });
sensorReadingSchema.index({ zoneId: 1, recordedAt: -1 });
sensorReadingSchema.index({ sensorId: 1, recordedAt: -1 });

module.exports = mongoose.model('SensorReading', sensorReadingSchema);
