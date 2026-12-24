const mongoose = require('mongoose');

const pipelineSchema = new mongoose.Schema(
  {
    pipelineCode: {
      type: String,
      required: [true, 'Pipeline code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Pipeline name is required'],
      trim: true,
    },
    zoneId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DistributionZone',
      required: [true, 'Distribution zone reference is required'],
      index: true,
    },
    material: {
      type: String,
      enum: ['ductile_iron', 'pvc', 'hdpe', 'steel', 'cast_iron', 'asbestos_cement'],
      required: [true, 'Pipeline material is required'],
    },
    diameterMm: {
      type: Number,
      required: [true, 'Diameter (mm) is required'],
      min: [10, 'Diameter must be at least 10 mm'],
      max: [5000, 'Diameter cannot exceed 5000 mm'],
    },
    lengthMeters: {
      type: Number,
      required: [true, 'Length (meters) is required'],
      min: [1, 'Length must be at least 1 meter'],
    },
    installYear: {
      type: Number,
      required: [true, 'Install year is required'],
      min: [1900, 'Install year must be 1900 or later'],
      max: [2100, 'Install year cannot exceed 2100'],
    },
    maxPressureBar: {
      type: Number,
      required: [true, 'Max pressure is required'],
      min: [1, 'Max pressure must be at least 1 bar'],
      max: [25, 'Max pressure cannot exceed 25 bar'],
      default: 6.0,
    },
    status: {
      type: String,
      enum: ['active', 'leak_suspected', 'under_repair', 'inactive'],
      default: 'active',
    },
    location: {
      startLat: { type: Number, min: -90, max: 90 },
      startLng: { type: Number, min: -180, max: 180 },
      endLat: { type: Number, min: -90, max: 90 },
      endLng: { type: Number, min: -180, max: 180 },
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
    collection: 'pipelines',
    timestamps: true,
  }
);

pipelineSchema.index({ zoneId: 1, status: 1 });

module.exports = mongoose.model('Pipeline', pipelineSchema);
