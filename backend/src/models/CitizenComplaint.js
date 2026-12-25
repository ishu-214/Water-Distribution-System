const mongoose = require('mongoose');

const citizenComplaintSchema = new mongoose.Schema(
  {
    complaintCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: [
        'pipeline_leakage',
        'supply_interruption',
        'water_wastage',
        'damaged_pipeline',
        'low_pressure',
        'other',
      ],
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Complaint title is required'],
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Complaint description is required'],
      trim: true,
    },
    location: {
      type: String,
      required: [true, 'Location is required'],
      trim: true,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
    },
    imageData: {
      type: String,
    },
    imageUrl: {
      type: String,
      trim: true,
    },
    evidenceFile: {
      filename: { type: String, trim: true },
      originalName: { type: String, trim: true },
      mimeType: { type: String, trim: true },
      size: { type: Number },
    },
    zoneId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DistributionZone',
    },
    pipelineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Pipeline',
    },
    status: {
      type: String,
      enum: ['submitted', 'received', 'under_review', 'assigned', 'in_progress', 'resolved', 'rejected'],
      default: 'submitted',
      index: true,
    },
    linkedIncidentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
    },
    resolutionNotes: {
      type: String,
      trim: true,
    },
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
      enum: ['user', 'seed_demo'],
      default: 'user',
    },
  },
  {
    collection: 'citizen_complaints',
    timestamps: true,
  }
);

citizenComplaintSchema.index({ citizenId: 1, createdAt: -1 });
citizenComplaintSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('CitizenComplaint', citizenComplaintSchema);
