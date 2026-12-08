import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import Payment, { PAYMENT_STATUSES } from '../models/Payment.js';
import QualityCheck from '../models/QualityCheck.js';
import WorkAssignment from '../models/WorkAssignment.js';
import {
  buildPaginationMeta,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { validatePaymentInput } from '../validators/workforceValidator.js';

function generatePaymentNumber() {
  const year = new Date().getFullYear();
  const timePart = String(Date.now()).slice(-5);
  const randPart = Math.floor(10 + Math.random() * 90);
  return `PAY-${year}-${timePart}${randPart}`;
}

async function computeAuthoritativeWages(input) {
  const {
    artisan: artisanId,
    workAssignment: assignmentId,
    periodStart,
    periodEnd,
    rejectionPolicy,
    dailyWageRate: overrideDailyWage,
  } = input;

  const artisan = await Artisan.findById(artisanId);
  if (!artisan) {
    const err = new Error('Artisan not found.');
    err.statusCode = 404;
    throw err;
  }

  if (artisan.paymentType === 'Piece-rate') {
    if (!assignmentId) {
      const err = new Error('A work assignment is required for piece-rate payment.');
      err.statusCode = 400;
      throw err;
    }

    const assignment = await WorkAssignment.findById(assignmentId);
    if (!assignment || String(assignment.artisan) !== String(artisan._id)) {
      const err = new Error('Work assignment not found for this artisan.');
      err.statusCode = 404;
      throw err;
    }

    const existingPayment = await Payment.findOne({
      artisan: artisan._id,
      workAssignment: assignment._id,
      paymentStatus: { $ne: 'Cancelled' },
    });
    if (existingPayment) {
      const err = new Error(
        `Payment (${existingPayment.paymentNumber}) has already been generated for this work assignment.`
      );
      err.statusCode = 409;
      throw err;
    }

    const checks = await QualityCheck.find({ production: assignment.production }).select(
      'inspectionType inspectedQuantity acceptedQuantity rejectedQuantity'
    );

    const totalInspected = checks
      .filter((c) => c.inspectionType !== 'Rework')
      .reduce((s, c) => s + c.inspectedQuantity, 0);
    const totalAccepted = checks.reduce((s, c) => s + c.acceptedQuantity, 0);
    const totalRejected = Math.max(0, totalInspected - totalAccepted);

    let payableUnits = assignment.completedQuantity;
    if (totalInspected > 0 && rejectionPolicy !== 'pay_all_completed') {
      const acceptedRatio = Math.min(1, totalAccepted / totalInspected);
      const rejectedRatio = Math.max(0, 1 - acceptedRatio);
      if (rejectionPolicy === 'exclude_rejected') {
        payableUnits = Number((assignment.completedQuantity * acceptedRatio).toFixed(2));
      } else if (rejectionPolicy === 'half_for_rejected') {
        payableUnits = Number(
          (assignment.completedQuantity * (acceptedRatio + 0.5 * rejectedRatio)).toFixed(2)
        );
      }
    }

    const amount = Number((payableUnits * assignment.ratePerUnit).toFixed(2));

    return {
      artisan,
      paymentType: 'Piece-rate',
      workAssignment: assignment._id,
      payableUnits,
      ratePerUnit: assignment.ratePerUnit,
      eligibleWorkingDays: 0,
      dailyWageRate: 0,
      amount,
      qualitySummary: { totalInspected, totalAccepted, totalRejected },
    };
  }

  // Daily wage calculation
  const overlapping = await Payment.findOne({
    artisan: artisan._id,
    paymentType: 'Daily wage',
    paymentStatus: { $ne: 'Cancelled' },
    periodStart: { $lte: periodEnd },
    periodEnd: { $gte: periodStart },
  });

  if (overlapping) {
    const err = new Error(
      `Daily wage payment (${overlapping.paymentNumber}) already exists for an overlapping period.`
    );
    err.statusCode = 409;
    throw err;
  }

  const attendanceRecords = await Attendance.find({
    artisan: artisan._id,
    date: { $gte: periodStart, $lte: periodEnd },
  }).select('status');

  const eligibleWorkingDays = attendanceRecords.reduce((days, rec) => {
    if (rec.status === 'Present') return days + 1;
    if (rec.status === 'Half-day') return days + 0.5;
    return days;
  }, 0);

  const dailyWageRate =
    artisan.dailyWage > 0
      ? artisan.dailyWage
      : overrideDailyWage !== undefined
        ? overrideDailyWage
        : 0;

  if (!Number.isFinite(dailyWageRate) || dailyWageRate <= 0) {
    const err = new Error('A positive daily wage rate is required to compute daily wage payouts.');
    err.statusCode = 400;
    throw err;
  }

  const amount = Number((eligibleWorkingDays * dailyWageRate).toFixed(2));

  return {
    artisan,
    paymentType: 'Daily wage',
    workAssignment: null,
    payableUnits: 0,
    ratePerUnit: 0,
    eligibleWorkingDays,
    dailyWageRate,
    amount,
    qualitySummary: null,
  };
}

export async function getPayments(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === 'Artisan') {
      const profile = await Artisan.findOne({ user: req.user._id });
      if (!profile) {
        return res.status(200).json({
          success: true,
          message: 'No artisan profile linked to your account yet.',
          data: {
            payments: [],
            summary: { totalPaid: 0, totalPending: 0 },
            pagination: buildPaginationMeta(0, page, limit),
          },
        });
      }
      filter.artisan = profile._id;
    } else if (req.query.artisan && isValidObjectId(req.query.artisan)) {
      filter.artisan = req.query.artisan;
    }

    if (req.query.paymentStatus) {
      filter.paymentStatus = req.query.paymentStatus;
    }
    if (req.query.paymentType) {
      filter.paymentType = req.query.paymentType;
    }

    const [payments, total, summaryAgg] = await Promise.all([
      Payment.find(filter)
        .populate('artisan', 'name phone paymentType dailyWage photo artisanCode')
        .populate({
          path: 'workAssignment',
          select: 'assignedQuantity completedQuantity ratePerUnit production',
          populate: { path: 'production', select: 'planNumber' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Payment.countDocuments(filter),
      Payment.aggregate([
        { $match: filter },
        {
          $group: {
            _id: '$paymentStatus',
            totalAmount: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    let totalPaid = 0;
    let totalPending = 0;
    for (const row of summaryAgg) {
      if (row._id === 'Paid') totalPaid = row.totalAmount;
      if (row._id === 'Pending') totalPending = row.totalAmount;
    }

    return res.status(200).json({
      success: true,
      message: 'Payments retrieved successfully',
      data: {
        payments,
        summary: {
          totalPaid: Number(totalPaid.toFixed(2)),
          totalPending: Number(totalPending.toFixed(2)),
        },
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getPaymentById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment ID.',
        data: null,
      });
    }

    const payment = await Payment.findById(req.params.id)
      .populate('artisan', 'name phone paymentType dailyWage artisanCode user')
      .populate({
        path: 'workAssignment',
        select: 'assignedQuantity completedQuantity ratePerUnit production',
        populate: { path: 'production', select: 'planNumber' },
      });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found.',
        data: null,
      });
    }

    if (req.user.role === 'Artisan') {
      const profile = await Artisan.findOne({ user: req.user._id }).select('_id');
      if (!profile || String(payment.artisan?._id || payment.artisan) !== String(profile._id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only view your own payment records.',
          data: null,
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Payment retrieved successfully',
      data: { payment },
    });
  } catch (error) {
    next(error);
  }
}

export async function previewWageCalculation(req, res, next) {
  try {
    const validation = validatePaymentInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const calc = await computeAuthoritativeWages(validation.data);

    return res.status(200).json({
      success: true,
      message: 'Wage calculation preview generated',
      data: { calculation: calc },
    });
  } catch (error) {
    next(error);
  }
}

export async function createPayment(req, res, next) {
  try {
    const validation = validatePaymentInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const calc = await computeAuthoritativeWages(validation.data);
    const initialStatus = req.body.markAsPaid ? 'Paid' : 'Pending';

    const payment = await Payment.create({
      paymentNumber: generatePaymentNumber(),
      artisan: calc.artisan._id,
      workAssignment: calc.workAssignment,
      paymentType: calc.paymentType,
      periodStart: validation.data.periodStart,
      periodEnd: validation.data.periodEnd,
      rejectionPolicy: validation.data.rejectionPolicy,
      payableUnits: calc.payableUnits,
      ratePerUnit: calc.ratePerUnit,
      eligibleWorkingDays: calc.eligibleWorkingDays,
      dailyWageRate: calc.dailyWageRate,
      amount: calc.amount,
      paymentStatus: initialStatus,
      paymentDate: initialStatus === 'Paid' ? new Date() : null,
      notes: validation.data.notes,
      createdBy: req.user._id,
    });

    await payment.populate('artisan', 'name phone paymentType');

    return res.status(201).json({
      success: true,
      message: 'Payment record created successfully',
      data: { payment },
    });
  } catch (error) {
    next(error);
  }
}

export async function updatePaymentStatus(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment ID.',
        data: null,
      });
    }

    const { paymentStatus } = req.body || {};
    if (!PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({
        success: false,
        message: `Payment status must be one of: ${PAYMENT_STATUSES.join(', ')}.`,
        data: null,
      });
    }

    const payment = await Payment.findById(req.params.id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment record not found.',
        data: null,
      });
    }

    if (['Paid', 'Cancelled'].includes(payment.paymentStatus)) {
      return res.status(409).json({
        success: false,
        message: `Payment is already '${payment.paymentStatus}' and cannot be changed.`,
        data: null,
      });
    }

    payment.paymentStatus = paymentStatus;
    if (paymentStatus === 'Paid' && !payment.paymentDate) {
      payment.paymentDate = new Date();
    }

    await payment.save();
    await payment.populate('artisan', 'name phone paymentType');

    return res.status(200).json({
      success: true,
      message: `Payment marked as ${payment.paymentStatus}`,
      data: { payment },
    });
  } catch (error) {
    next(error);
  }
}
