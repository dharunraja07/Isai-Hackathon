import mongoose from 'mongoose';

const rawMaterialSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Material name is required'],
      trim: true,
      minlength: [2, 'Material name must be at least 2 characters'],
      maxlength: [120, 'Material name cannot exceed 120 characters'],
    },
    sku: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      required: [true, 'Material category is required'],
      trim: true,
      maxlength: [60, 'Category cannot exceed 60 characters'],
    },
    unit: {
      type: String,
      required: [true, 'Unit of measurement is required'],
      trim: true,
      maxlength: [30, 'Unit cannot exceed 30 characters'],
    },
    availableStock: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Available stock cannot be negative'],
    },
    minimumStock: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Minimum stock cannot be negative'],
    },
    unitCost: {
      type: Number,
      required: [true, 'Unit cost is required'],
      min: [0, 'Unit cost cannot be negative'],
    },
    image: {
      type: String,
      trim: true,
      default: '',
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

rawMaterialSchema.index({ name: 'text', category: 'text' });

const RawMaterial = mongoose.model('RawMaterial', rawMaterialSchema);

export default RawMaterial;
