import { Router } from 'express';
import multer from 'multer';
import {
  adminUpdateUserProfile,
  adminUploadUserProfilePicture,
  approveUser,
  createManager,
  deleteUser,
  getAllUsers,
  getMe,
  login,
  register,
  rejectUser,
  updateProfile,
  uploadProfilePicture,
} from '../controllers/authController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      const err = new Error('Only JPEG, PNG, WEBP, and GIF image files are allowed.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.patch('/me', protect, updateProfile);
router.post('/me/profile-picture', protect, upload.single('image'), uploadProfilePicture);
router.get('/users', protect, authorizeRoles('Admin', 'Manager'), getAllUsers);
router.post('/managers', protect, authorizeRoles('Admin'), createManager);
router.patch('/users/:id', protect, authorizeRoles('Admin'), adminUpdateUserProfile);
router.delete('/users/:id', protect, authorizeRoles('Admin'), deleteUser);
router.post(
  '/users/:id/profile-picture',
  protect,
  authorizeRoles('Admin'),
  upload.single('image'),
  adminUploadUserProfilePicture
);
router.patch('/users/:id/approve', protect, authorizeRoles('Admin', 'Manager'), approveUser);
router.patch('/users/:id/reject', protect, authorizeRoles('Admin', 'Manager'), rejectUser);

export default router;
