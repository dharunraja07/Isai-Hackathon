import mongoose from 'mongoose';

export const ASSIGNMENT_STATUSES = ['Assigned', 'In Progress', 'Completed'];

const workAssignmentSchema = new mongoose.Schema(
  {
    production: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Production',
      required: [true, 'Production plan is required'],
    },
    artisan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Artisan',
      required: [true, 'Artisan is required'],
    },
    assignedQuantity: {
      type: Number,
      required: [true, 'Assigned quantity is required'],
      min: [1, 'Assigned quantity must be at least 1'],
    },
    completedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Completed quantity cannot be negative'],
    },
    ratePerUnit: {
      type: Number,
      required: [true, 'Rate per unit is required'],
      min: [0, 'Rate per unit cannot be negative'],
    },
    status: {
      type: String,
      enum: ASSIGNMENT_STATUSES,
      default: 'Assigned',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Notes cannot exceed 300 characters'],
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

workAssignmentSchema.index({ production: 1, artisan: 1 });
workAssignmentSchema.index({ artisan: 1, status: 1 });

const WorkAssignment = mongoose.model('WorkAssignment', workAssignmentSchema);

export default WorkAssignment;
