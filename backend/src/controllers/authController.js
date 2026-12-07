import Artisan, { ARTISAN_PAYMENT_TYPES } from '../models/Artisan.js';
import User from '../models/User.js';
import { isValidObjectId } from '../utils/apiHelpers.js';
import { generateToken } from '../utils/generateToken.js';
import { runWithTransaction } from '../utils/transactionHelper.js';
import {
  validateCreateManagerInput,
  validateLoginInput,
  validateProfileUpdateInput,
  validateRegisterInput,
} from '../validators/authValidator.js';

function formatUserResponse(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    isActive: user.isActive,
    approvalStatus: user.approvalStatus || 'Approved',
    createdAt: user.createdAt,
  };
}

function generateArtisanCode() {
  const suffix = String(Date.now()).slice(-4);
  const rand = Math.floor(10 + Math.random() * 90);
  return `KTV-ART-${suffix}${rand}`;
}

export async function register(req, res, next) {
  try {
    const validation = validateRegisterInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { name, email, password, phone } = validation.data;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
        data: null,
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      phone,
      role: 'Artisan',
      isActive: false,
      approvalStatus: 'Pending',
    });

    return res.status(201).json({
      success: true,
      message:
        'Artisan registration submitted. An administrator must approve your account before you can sign in.',
      data: {
        pendingApproval: true,
        user: formatUserResponse(user),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createManager(req, res, next) {
  try {
    const validation = validateCreateManagerInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { name, email, password, phone } = validation.data;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
        data: null,
      });
    }

    const manager = await User.create({
      name,
      email,
      password,
      phone,
      role: 'Manager',
      isActive: true,
      approvalStatus: 'Approved',
      approvedBy: req.user._id,
      approvedAt: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: 'Manager account created successfully.',
      data: {
        user: formatUserResponse(manager),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function approveUser(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
        data: null,
      });
    }

    const result = await runWithTransaction(async (session) => {
      const user = await User.findById(req.params.id).session(session);
      if (!user) {
        const err = new Error('User not found.');
        err.statusCode = 404;
        throw err;
      }

      const requestedPaymentType = req.body?.paymentType || 'Piece-rate';
      const requestedDailyWage = Number(req.body?.dailyWage || 0);
      if (!ARTISAN_PAYMENT_TYPES.includes(requestedPaymentType)) {
        const err = new Error(`Payment type must be one of: ${ARTISAN_PAYMENT_TYPES.join(', ')}.`);
        err.statusCode = 400;
        throw err;
      }
      if (!Number.isFinite(requestedDailyWage) || requestedDailyWage < 0) {
        const err = new Error('Daily wage must be a non-negative number.');
        err.statusCode = 400;
        throw err;
      }

      if (user.approvalStatus === 'Approved' && user.isActive) {
        // Idempotent check: still ensure Artisan profile exists if role is Artisan
        let existingProfile = null;
        if (user.role === 'Artisan') {
          existingProfile = await Artisan.findOne({ user: user._id }).session(session);
          if (!existingProfile) {
            const [createdProfile] = await Artisan.create(
              [
                {
                  name: user.name,
                  artisanCode: generateArtisanCode(),
                  phone: user.phone || '0000000000',
                  skills: Array.isArray(req.body?.skills)
                    ? req.body.skills
                    : ['Handcrafted Artisan'],
                  paymentType: requestedPaymentType,
                  dailyWage: requestedDailyWage,
                  location: req.body?.location || '',
                  address: req.body?.address || '',
                  isActive: true,
                  user: user._id,
                },
              ],
              session ? { session } : {}
            );
            existingProfile = createdProfile;
          }
        }
        return { user, artisanProfile: existingProfile, alreadyApproved: true };
      }

      user.isActive = true;
      user.approvalStatus = 'Approved';
      user.approvedBy = req.user._id;
      user.approvedAt = new Date();
      await user.save(session ? { session } : {});

      let artisanProfile = null;
      if (user.role === 'Artisan') {
        artisanProfile = await Artisan.findOne({ user: user._id }).session(session);
        if (!artisanProfile) {
          const skills = Array.isArray(req.body?.skills)
            ? req.body.skills.map((s) => String(s).trim()).filter(Boolean)
            : typeof req.body?.skills === 'string' && req.body.skills.trim()
              ? req.body.skills
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : ['Handcrafted Artisan'];

          const [createdProfile] = await Artisan.create(
            [
              {
                name: user.name,
                artisanCode: generateArtisanCode(),
                phone: user.phone || '0000000000',
                skills,
                paymentType: requestedPaymentType,
                dailyWage: requestedDailyWage,
                location: req.body?.location || '',
                address: req.body?.address || '',
                isActive: true,
                user: user._id,
              },
            ],
            session ? { session } : {}
          );
          artisanProfile = createdProfile;
        } else if (!artisanProfile.isActive) {
          artisanProfile.isActive = true;
          await artisanProfile.save(session ? { session } : {});
        }
      }

      return { user, artisanProfile, alreadyApproved: false };
    });

    return res.status(200).json({
      success: true,
      message: result.alreadyApproved
        ? 'Account is already approved and linked.'
        : 'Account approved and activated successfully.',
      data: {
        user: formatUserResponse(result.user),
        artisanProfile: result.artisanProfile,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function rejectUser(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
        data: null,
      });
    }

    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({
        success: false,
        message: 'Administrators cannot deactivate or reject their own account.',
        data: null,
      });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
        data: null,
      });
    }

    user.isActive = false;
    user.approvalStatus = 'Rejected';
    await user.save();

    if (user.role === 'Artisan') {
      await Artisan.findOneAndUpdate({ user: user._id }, { $set: { isActive: false } });
    }

    return res.status(200).json({
      success: true,
      message: 'User account deactivated / rejected.',
      data: {
        user: formatUserResponse(user),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const validation = validateLoginInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { email, password } = validation.data;

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
        data: null,
      });
    }

    const isPasswordMatch = await user.comparePassword(password);
    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
        data: null,
      });
    }

    if (user.approvalStatus === 'Pending') {
      return res.status(403).json({
        success: false,
        message: 'Your Artisan account is pending administrator approval.',
        data: null,
      });
    }

    if (user.approvalStatus === 'Rejected') {
      return res.status(403).json({
        success: false,
        message: 'Your account registration was rejected. Contact an administrator.',
        data: null,
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact an administrator.',
        data: null,
      });
    }

    const token = generateToken(user);

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: formatUserResponse(user),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    message: 'Authenticated user retrieved',
    data: {
      user: formatUserResponse(req.user),
    },
  });
}

export async function updateProfile(req, res, next) {
  try {
    const validation = validateProfileUpdateInput(req.body);
    if (!validation.isValid) {
      const isForbiddenField =
        req.body?.role !== undefined ||
        req.body?.isActive !== undefined ||
        req.body?.approvalStatus !== undefined;
      return res.status(isForbiddenField ? 403 : 400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const updates = validation.data;
    if (updates.name !== undefined) req.user.name = updates.name;
    if (updates.phone !== undefined) req.user.phone = updates.phone;
    await req.user.save();

    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: formatUserResponse(req.user),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllUsers(req, res, next) {
  try {
    const users = await User.find().sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      message: 'Users retrieved successfully',
      data: {
        users: users.map(formatUserResponse),
      },
    });
  } catch (error) {
    next(error);
  }
}
