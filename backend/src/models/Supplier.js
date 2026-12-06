import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Supplier name is required'],
      trim: true,
      minlength: [2, 'Supplier name must be at least 2 characters'],
      maxlength: [120, 'Supplier name cannot exceed 120 characters'],
    },
    phone: {
      type: String,
      required: [true, 'Supplier phone is required'],
      trim: true,
      maxlength: [20, 'Phone cannot exceed 20 characters'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      match: [/^$|\S+@\S+\.\S+/, 'Please provide a valid email address'],
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
  },
  {
    timestamps: true,
  }
);

supplierSchema.index({ name: 'text', phone: 'text', email: 'text' });

const Supplier = mongoose.model('Supplier', supplierSchema);

export default Supplier;
