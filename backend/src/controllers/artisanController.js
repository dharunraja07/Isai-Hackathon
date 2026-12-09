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
import { runWithTransaction } from '../utils/transactionHelper.js';
import { validateArtisanInput } from '../validators/workforceValidator.js';

export async function generateNextArtisanCode(session = null) {
  const existing = await Artisan.find({
    artisanCode: /^(?:ART-KTV|KTV-ART)-\d{1,4}$/i,
  })
    .select('artisanCode')
    .session(session)
    .lean();
  let maxNum = 0;
  for (const row of existing) {
    const match = row.artisanCode.match(/^(?:ART-KTV|KTV-ART)-(\d{1,4})$/i);
    const num = match ? Number.parseInt(match[1], 10) : 0;
    if (Number.isFinite(num) && num > maxNum) {
      maxNum = num;
    }
  }
  return `ART-KTV-${String(maxNum + 1).padStart(3, '0')}`;
}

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

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!validation.data.user && (email || password)) {
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'A valid login email address is required for the artisan account.',
          data: null,
        });
      }
      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Login password must be at least 6 characters long.',
          data: null,
        });
      }
    }

    const created = await runWithTransaction(async (session) => {
      let linkedUserId = validation.data.user || null;
      let createdUser = null;

      if (linkedUserId) {
        const linkedUser = await User.findById(linkedUserId).session(session);
        if (!linkedUser || linkedUser.role !== 'Artisan') {
          const err = new Error('Linked user must exist and hold the Artisan role.');
          err.statusCode = 400;
          throw err;
        }
        const duplicateProfile = await Artisan.findOne({ user: linkedUserId }).session(session);
        if (duplicateProfile) {
          const err = new Error('An Artisan profile is already linked to this user account.');
          err.statusCode = 409;
          throw err;
        }
      } else if (email && password) {
        const existingUser = await User.findOne({ email }).session(session);
        if (existingUser) {
          const err = new Error('An account with this email address already exists.');
          err.statusCode = 409;
          throw err;
        }

        const [newUser] = await User.create(
          [
            {
              name: validation.data.name,
              email,
              password,
              phone: validation.data.phone,
              address: validation.data.address || validation.data.location || '',
              role: 'Artisan',
              isActive: true,
              approvalStatus: 'Approved',
              approvedBy: req.user._id,
              approvedAt: new Date(),
            },
          ],
          session ? { session } : {}
        );
        createdUser = newUser;
        linkedUserId = newUser._id;
      }

      const generatedCode = await generateNextArtisanCode(session);

      const [artisan] = await Artisan.create(
        [{ ...validation.data, artisanCode: generatedCode, user: linkedUserId }],
        session ? { session } : {}
      );

      if (createdUser) {
        await artisan.populate('user', 'email role');
      }

      return artisan;
    });

    return res.status(201).json({
      success: true,
      message: 'Artisan registered successfully',
      data: { artisan: created },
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

    const { artisanCode: _ignoredCode, ...updateFields } = validation.data;
    const artisan = await Artisan.findByIdAndUpdate(req.params.id, updateFields, {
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

export async function deleteArtisan(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid artisan ID.',
        data: null,
      });
    }

    const deletedName = await runWithTransaction(async (session) => {
      const artisan = await Artisan.findById(req.params.id).session(session);
      if (!artisan) {
        const err = new Error('Artisan not found.');
        err.statusCode = 404;
        throw err;
      }

      if (artisan.user) {
        await User.findByIdAndUpdate(
          artisan.user,
          { $set: { isActive: false, approvalStatus: 'Rejected' } },
          { session }
        );
        await User.deleteOne({ _id: artisan.user, role: 'Artisan' }).session(session);
      }

      await Artisan.deleteOne({ _id: artisan._id }).session(session);
      return artisan.name;
    });

    return res.status(200).json({
      success: true,
      message: `Artisan "${deletedName}" deleted permanently.`,
      data: null,
    });
  } catch (error) {
    next(error);
  }
}
