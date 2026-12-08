import Artisan from '../models/Artisan.js';
import Attendance from '../models/Attendance.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import WorkAssignment from '../models/WorkAssignment.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { validateArtisanInput } from '../validators/workforceValidator.js';

export async function getArtisans(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.paymentType) {
      filter.paymentType = req.query.paymentType;
    }
    if (req.query.isActive === 'true' || req.query.isActive === 'false') {
      filter.isActive = req.query.isActive === 'true';
    }
    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { skills: regex }, { address: regex }];
    }

    const [artisans, total] = await Promise.all([
      Artisan.find(filter)
        .populate('user', 'email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Artisan.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Artisans retrieved successfully',
      data: {
        artisans,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getArtisanById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid artisan ID.',
        data: null,
      });
    }

    const artisan = await Artisan.findById(req.params.id).populate('user', 'email role');
    if (!artisan) {
      return res.status(404).json({
        success: false,
        message: 'Artisan not found.',
        data: null,
      });
    }

    const [assignments, attendance, payments] = await Promise.all([
      WorkAssignment.find({ artisan: artisan._id })
        .populate({
          path: 'production',
          select: 'planNumber status product',
          populate: { path: 'product', select: 'name unit' },
        })
        .sort({ createdAt: -1 }),
      Attendance.find({ artisan: artisan._id }).sort({ date: -1 }).limit(30),
      Payment.find({ artisan: artisan._id }).sort({ createdAt: -1 }).limit(20),
    ]);

    const totalAssigned = assignments.reduce((s, a) => s + a.assignedQuantity, 0);
    const totalCompleted = assignments.reduce((s, a) => s + a.completedQuantity, 0);

    return res.status(200).json({
      success: true,
      message: 'Artisan profile retrieved successfully',
      data: {
        artisan,
        performance: {
          assignmentCount: assignments.length,
          totalAssigned,
          totalCompleted,
        },
        assignments,
        attendance,
        payments,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyArtisanProfile(req, res, next) {
  try {
    const artisan = await Artisan.findOne({ user: req.user._id }).populate('user', 'email role');
    if (!artisan) {
      return res.status(404).json({
        success: false,
        message: 'No artisan profile is linked to this user account.',
        data: null,
      });
    }

    const [assignments, attendance, payments] = await Promise.all([
      WorkAssignment.find({ artisan: artisan._id })
        .populate({
          path: 'production',
          select: 'planNumber status product',
          populate: { path: 'product', select: 'name unit' },
        })
        .sort({ createdAt: -1 }),
      Attendance.find({ artisan: artisan._id }).sort({ date: -1 }).limit(30),
      Payment.find({ artisan: artisan._id }).sort({ createdAt: -1 }).limit(20),
    ]);

    const totalAssigned = assignments.reduce((s, a) => s + a.assignedQuantity, 0);
    const totalCompleted = assignments.reduce((s, a) => s + a.completedQuantity, 0);

    return res.status(200).json({
      success: true,
      message: 'My artisan profile retrieved successfully',
      data: {
        artisan,
        performance: {
          assignmentCount: assignments.length,
          totalAssigned,
          totalCompleted,
        },
        assignments,
        attendance,
        payments,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createArtisan(req, res, next) {
  try {
    const validation = validateArtisanInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    if (validation.data.user) {
      const linkedUser = await User.findById(validation.data.user);
      if (!linkedUser || linkedUser.role !== 'Artisan') {
        return res.status(400).json({
          success: false,
          message: 'Linked user must exist and hold the Artisan role.',
          data: null,
        });
      }
      const duplicateProfile = await Artisan.findOne({ user: validation.data.user });
      if (duplicateProfile) {
        return res.status(409).json({
          success: false,
          message: 'An Artisan profile is already linked to this user account.',
          data: null,
        });
      }
    }

    const artisan = await Artisan.create(validation.data);

    return res.status(201).json({
      success: true,
      message: 'Artisan registered successfully',
      data: { artisan },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateArtisan(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid artisan ID.',
        data: null,
      });
    }

    const validation = validateArtisanInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    if (validation.data.user) {
      const linkedUser = await User.findById(validation.data.user);
      if (!linkedUser || linkedUser.role !== 'Artisan') {
        return res.status(400).json({
          success: false,
          message: 'Linked user must exist and hold the Artisan role.',
          data: null,
        });
      }
      const duplicateProfile = await Artisan.findOne({
        user: validation.data.user,
        _id: { $ne: req.params.id },
      });
      if (duplicateProfile) {
        return res.status(409).json({
          success: false,
          message: 'Another Artisan profile is already linked to this user account.',
          data: null,
        });
      }
    }

    const artisan = await Artisan.findByIdAndUpdate(req.params.id, validation.data, {
      new: true,
      runValidators: true,
    });

    if (!artisan) {
      return res.status(404).json({
        success: false,
        message: 'Artisan not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Artisan updated successfully',
      data: { artisan },
    });
  } catch (error) {
    next(error);
  }
}
