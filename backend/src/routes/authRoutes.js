import { Router } from 'express';
import {
  approveUser,
  createManager,
  getAllUsers,
  getMe,
  login,
  register,
  rejectUser,
  updateProfile,
} from '../controllers/authController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.patch('/me', protect, updateProfile);
router.get('/users', protect, authorizeRoles('Admin'), getAllUsers);
router.post('/managers', protect, authorizeRoles('Admin'), createManager);
router.patch('/users/:id/approve', protect, authorizeRoles('Admin'), approveUser);
router.patch('/users/:id/reject', protect, authorizeRoles('Admin'), rejectUser);

export default router;
