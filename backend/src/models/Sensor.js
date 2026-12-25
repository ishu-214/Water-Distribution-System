const mongoose = require('mongoose');

const sensorSchema = new mongoose.Schema(
  {
    sensorCode: {
      type: String,
      required: [true, 'Sensor code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Sensor name is required'],
      trim: true,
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
    status: {
      type: String,
      enum: ['online', 'offline', 'warning', 'critical'],
      default: 'online',
      index: true,
    },
    connectivity: {
      type: String,
      enum: ['connected', 'intermittent', 'disconnected'],
      default: 'connected',
    },
    batteryLevel: {
      type: Number,
      min: 0,
      max: 100,
      default: 95,
    },
    lastCommunicationAt: {
      type: Date,
      default: Date.now,
    },
    maintenanceRequired: {
      type: Boolean,
      default: false,
    },
    location: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },
    healthHistory: [
      {
        status: String,
        batteryLevel: Number,
        note: String,
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    isDemoData: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['user', 'iot_real', 'seed_demo', 'live_demo'],
      default: 'user',
      index: true,
    },
  },
  {
    collection: 'sensors',
    timestamps: true,
  }
);

sensorSchema.index({ pipelineId: 1, status: 1 });

module.exports = mongoose.model('Sensor', sensorSchema);
