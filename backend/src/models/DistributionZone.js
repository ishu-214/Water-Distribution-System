const mongoose = require('mongoose');

const distributionZoneSchema = new mongoose.Schema(
  {
    zoneCode: {
      type: String,
      required: [true, 'Zone code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: [true, 'Zone name is required'],
      trim: true,
      minlength: [2, 'Zone name must be at least 2 characters'],
    },
    district: {
      type: String,
      required: [true, 'District is required'],
      trim: true,
    },
    populationServed: {
      type: Number,
      min: [0, 'Population served cannot be negative'],
      default: 0,
    },
    areaSqKm: {
      type: Number,
      min: [0, 'Area cannot be negative'],
      default: 0,
    },
    targetPressureBar: {
      type: Number,
      required: [true, 'Target pressure is required'],
      min: [0.5, 'Target pressure must be at least 0.5 bar'],
      max: [15, 'Target pressure cannot exceed 15 bar'],
      default: 3.5,
    },
    status: {
      type: String,
      enum: ['normal', 'warning', 'critical', 'maintenance'],
      default: 'normal',
    },
    managerId: {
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
      enum: ['user', 'seed_demo', 'live_demo'],
      default: 'user',
      index: true,
    },
  },
  {
    collection: 'distribution_zones',
    timestamps: true,
  }
);

distributionZoneSchema.index({ status: 1, district: 1 });

module.exports = mongoose.model('DistributionZone', distributionZoneSchema);
