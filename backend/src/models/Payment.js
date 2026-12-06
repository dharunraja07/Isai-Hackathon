import mongoose from 'mongoose';

export const PAYMENT_STATUSES = ['Pending', 'Paid', 'Cancelled'];
export const REJECTION_POLICIES = ['exclude_rejected', 'pay_all_completed', 'half_for_rejected'];

const paymentSchema = new mongoose.Schema(
  {
    paymentNumber: {
      type: String,
      unique: true,
      required: true,
      trim: true,
    },
    artisan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Artisan',
      required: [true, 'Artisan is required'],
    },
    workAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkAssignment',
      default: null,
    },
    paymentType: {
      type: String,
      enum: ['Daily wage', 'Piece-rate'],
      required: true,
    },
    periodStart: {
      type: Date,
      required: [true, 'Period start date is required'],
    },
    periodEnd: {
      type: Date,
      required: [true, 'Period end date is required'],
    },
    rejectionPolicy: {
      type: String,
      enum: REJECTION_POLICIES,
      default: 'exclude_rejected',
    },
    payableUnits: {
      type: Number,
      default: 0,
      min: 0,
    },
    ratePerUnit: {
      type: Number,
      default: 0,
      min: 0,
    },
    eligibleWorkingDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    dailyWageRate: {
      type: Number,
      default: 0,
      min: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: [0, 'Payment amount cannot be negative'],
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'Pending',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [400, 'Notes cannot exceed 400 characters'],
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

paymentSchema.index({ artisan: 1, periodStart: 1, periodEnd: 1 });
paymentSchema.index({ workAssignment: 1 });
paymentSchema.index({ paymentStatus: 1 });

const Payment = mongoose.model('Payment', paymentSchema);

export default Payment;
