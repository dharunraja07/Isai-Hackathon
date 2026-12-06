import mongoose from 'mongoose';

export const PRODUCTION_STATUSES = [
  'Planned',
  'Materials Pending',
  'Ready',
  'In Progress',
  'Quality Check',
  'Completed',
  'Cancelled',
];

const materialRequirementSchema = new mongoose.Schema(
  {
    material: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RawMaterial',
      required: true,
    },
    materialName: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    requiredQuantity: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const productionHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: PRODUCTION_STATUSES,
      required: true,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const productionSchema = new mongoose.Schema(
  {
    planNumber: {
      type: String,
      unique: true,
      required: true,
      trim: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: [true, 'Order is required'],
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product is required'],
    },
    plannedQuantity: {
      type: Number,
      required: [true, 'Planned quantity is required'],
      min: [1, 'Planned quantity must be at least 1'],
    },
    completedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Completed quantity cannot be negative'],
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required'],
    },
    expectedEndDate: {
      type: Date,
      required: [true, 'Expected end date is required'],
    },
    status: {
      type: String,
      enum: PRODUCTION_STATUSES,
      default: 'Planned',
    },
    materialRequirements: {
      type: [materialRequirementSchema],
      default: [],
    },
    materialsConsumed: {
      type: Boolean,
      default: false,
    },
    materialsConsumedAt: {
      type: Date,
      default: null,
    },
    history: {
      type: [productionHistorySchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

productionSchema.index({ order: 1, product: 1 });
productionSchema.index({ status: 1, expectedEndDate: 1 });

const Production = mongoose.model('Production', productionSchema);

export default Production;
