import mongoose from 'mongoose';

export const REWORK_STATUSES = ['None', 'Pending Rework', 'In Rework', 'Rework Completed'];
export const INSPECTION_TYPES = ['Initial', 'Rework'];

const qualityCheckSchema = new mongoose.Schema(
  {
    production: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Production',
      required: [true, 'Production plan is required'],
    },
    inspectionType: {
      type: String,
      enum: INSPECTION_TYPES,
      default: 'Initial',
    },
    parentQualityCheck: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QualityCheck',
      default: null,
    },
    reworkInspectedQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    inspectedQuantity: {
      type: Number,
      required: [true, 'Inspected quantity is required'],
      min: [1, 'Inspected quantity must be at least 1'],
    },
    acceptedQuantity: {
      type: Number,
      required: [true, 'Accepted quantity is required'],
      min: [0, 'Accepted quantity cannot be negative'],
    },
    rejectedQuantity: {
      type: Number,
      required: [true, 'Rejected quantity is required'],
      min: [0, 'Rejected quantity cannot be negative'],
    },
    reworkQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Rework quantity cannot be negative'],
    },
    reworkStatus: {
      type: String,
      enum: REWORK_STATUSES,
      default: 'None',
    },
    defectPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    defects: {
      type: [String],
      default: [],
    },
    images: {
      type: [String],
      default: [],
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Remarks cannot exceed 500 characters'],
    },
    inspectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    inspectionDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

qualityCheckSchema.index({ production: 1, inspectionDate: -1 });

const QualityCheck = mongoose.model('QualityCheck', qualityCheckSchema);

export default QualityCheck;
