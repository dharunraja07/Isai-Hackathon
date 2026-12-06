import mongoose from 'mongoose';

export const ARTISAN_PAYMENT_TYPES = ['Daily wage', 'Piece-rate'];

const artisanSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Artisan name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    artisanCode: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      maxlength: [20, 'Phone cannot exceed 20 characters'],
    },
    skills: {
      type: [String],
      default: [],
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    location: {
      type: String,
      trim: true,
      default: '',
    },
    photo: {
      type: String,
      trim: true,
      default: '',
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    paymentType: {
      type: String,
      enum: ARTISAN_PAYMENT_TYPES,
      default: 'Piece-rate',
    },
    dailyWage: {
      type: Number,
      default: 0,
      min: [0, 'Daily wage cannot be negative'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

artisanSchema.index({ name: 'text', phone: 'text', skills: 'text' });
artisanSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { user: { $type: 'objectId' } } }
);

const Artisan = mongoose.model('Artisan', artisanSchema);

export default Artisan;
