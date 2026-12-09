import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig, isCloudinaryConfigured } from '../config/cloudinary.js';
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
import { generateNextArtisanCode } from './artisanController.js';

function formatUserResponse(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    address: user.address || '',
    profilePicture: user.profilePicture || '',
    isActive: user.isActive,
    approvalStatus: user.approvalStatus || 'Approved',
    createdAt: user.createdAt,
  };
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

      if (req.user.role === 'Manager' && user.role !== 'Artisan') {
        const err = new Error('Managers can only approve Artisan accounts.');
        err.statusCode = 403;
        throw err;
      }

      if (user.approvalStatus === 'Approved' && user.isActive) {
        // Idempotent check: still ensure Artisan profile exists if role is Artisan
        let existingProfile = null;
        if (user.role === 'Artisan') {
          existingProfile = await Artisan.findOne({ user: user._id }).session(session);
          if (!existingProfile) {
            const nextCode = await generateNextArtisanCode(session);
            const [createdProfile] = await Artisan.create(
              [
                {
                  name: user.name,
                  artisanCode: nextCode,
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

          const nextCode = await generateNextArtisanCode(session);
          const [createdProfile] = await Artisan.create(
            [
              {
                name: user.name,
                artisanCode: nextCode,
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

    if (req.user.role === 'Manager' && user.role !== 'Artisan') {
      return res.status(403).json({
        success: false,
        message: 'Managers can only deactivate or reject Artisan accounts.',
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

async function applyProfileUpdates(targetUser, body) {
  const validation = validateProfileUpdateInput(body);
  if (!validation.isValid) {
    const isForbiddenField =
      body?.role !== undefined ||
      body?.isActive !== undefined ||
      body?.approvalStatus !== undefined;
    const err = new Error(validation.errors.join(' '));
    err.statusCode = isForbiddenField ? 403 : 400;
    throw err;
  }

  const updates = validation.data;

  if (updates.email !== undefined && updates.email !== targetUser.email) {
    const emailInUse = await User.exists({
      email: updates.email,
      _id: { $ne: targetUser._id },
    });
    if (emailInUse) {
      const err = new Error('An account with this email address already exists.');
      err.statusCode = 409;
      throw err;
    }
    targetUser.email = updates.email;
  }

  if (updates.name !== undefined) targetUser.name = updates.name;
  if (updates.phone !== undefined) targetUser.phone = updates.phone;
  if (updates.address !== undefined) targetUser.address = updates.address;
  if (updates.profilePicture !== undefined) targetUser.profilePicture = updates.profilePicture;
  await targetUser.save();

  if (targetUser.role === 'Artisan') {
    const artisanUpdates = {};
    if (updates.name !== undefined) artisanUpdates.name = updates.name;
    if (updates.phone !== undefined) artisanUpdates.phone = updates.phone;
    if (updates.address !== undefined) artisanUpdates.address = updates.address;
    if (updates.profilePicture !== undefined) artisanUpdates.photo = updates.profilePicture;
    if (Object.keys(artisanUpdates).length > 0) {
      await Artisan.findOneAndUpdate({ user: targetUser._id }, { $set: artisanUpdates });
    }
  }

  return targetUser;
}

async function saveProfilePicture(targetUser, file) {
  if (!file) {
    const err = new Error('Please attach a profile picture image file.');
    err.statusCode = 400;
    throw err;
  }

  let imageUrl = '';
  if (isCloudinaryConfigured()) {
    cloudinary.config(getCloudinaryConfig());
    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        { folder: 'artisan-erp/profiles' },
        (error, uploaded) => {
          if (error) reject(error);
          else resolve(uploaded);
        }
      );
      uploadStream.end(file.buffer);
    });
    imageUrl = result.secure_url;
  } else {
    imageUrl = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
  }

  targetUser.profilePicture = imageUrl;
  await targetUser.save();

  if (targetUser.role === 'Artisan') {
    await Artisan.findOneAndUpdate(
      { user: targetUser._id },
      { $set: { photo: imageUrl } }
    );
  }

  return imageUrl;
}

export async function updateProfile(req, res, next) {
  try {
    const updatedUser = await applyProfileUpdates(req.user, req.body);
    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      data: {
        user: formatUserResponse(updatedUser),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function uploadProfilePicture(req, res, next) {
  try {
    const imageUrl = await saveProfilePicture(req.user, req.file);
    return res.status(200).json({
      success: true,
      message: 'Profile picture updated successfully',
      data: {
        imageUrl,
        user: formatUserResponse(req.user),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function adminUpdateUserProfile(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.', data: null });
    }
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.', data: null });
    }
    const updatedUser = await applyProfileUpdates(targetUser, req.body);
    return res.status(200).json({
      success: true,
      message: 'User profile updated successfully',
      data: { user: formatUserResponse(updatedUser) },
    });
  } catch (error) {
    next(error);
  }
}

export async function adminUploadUserProfilePicture(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.', data: null });
    }
    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found.', data: null });
    }
    const imageUrl = await saveProfilePicture(targetUser, req.file);
    return res.status(200).json({
      success: true,
      message: 'User profile picture updated successfully',
      data: { imageUrl, user: formatUserResponse(targetUser) },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteUser(req, res, next) {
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
        message: 'Administrators cannot delete their own account.',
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

      if (user.role === 'Admin') {
        const err = new Error('Administrator accounts cannot be deleted.');
        err.statusCode = 403;
        throw err;
      }

      if (user.role === 'Artisan') {
        await Artisan.deleteOne({ user: user._id }).session(session);
      }

      user.isActive = false;
      user.approvalStatus = 'Rejected';
      await user.save(session ? { session } : {});
      await User.deleteOne({ _id: user._id }).session(session);
      return { name: user.name, role: user.role };
    });

    return res.status(200).json({
      success: true,
      message: `${result.role} "${result.name}" deleted permanently.`,
      data: null,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAllUsers(req, res, next) {
  try {
    const filter = req.user.role === 'Manager' ? { role: 'Artisan' } : {};
    const users = await User.find(filter).sort({ createdAt: -1 });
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
