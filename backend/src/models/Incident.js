const mongoose = require('mongoose');

const incidentSchema = new mongoose.Schema(
  {
    incidentCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true,
    },
    alertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeakageAlert',
      index: true,
    },
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CitizenComplaint',
      index: true,
    },
    pipelineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pipeline',
      index: true,
    },
    zoneId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DistributionZone',
      index: true,
    },
    sensorId: {
      type: String,
      trim: true,
    },
    location: {
      type: String,
      trim: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'assigned', 'accepted', 'in_progress', 'awaiting_parts', 'awaiting_verification', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    assignedTechnicianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    assignedAt: {
      type: Date,
    },
    dueDate: {
      type: Date,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    verifiedAt: {
      type: Date,
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    maintenanceRecords: [
      {
        action: { type: String, required: true, trim: true },
        notes: { type: String, trim: true },
        partsUsed: { type: String, trim: true },
        beforePhoto: { type: String },
        afterPhoto: { type: String },
        technicianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    history: [
      {
        status: String,
        note: String,
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    isDemoData: {
      type: Boolean,
      default: false,
      index: true,
    },
    source: {
      type: String,
      enum: ['user', 'seed_demo', 'live_demo'],
      default: 'user',
    },
  },
  {
    collection: 'incidents',
    timestamps: true,
  }
);

incidentSchema.index({ status: 1, priority: 1, createdAt: -1 });

module.exports = mongoose.model('Incident', incidentSchema);
