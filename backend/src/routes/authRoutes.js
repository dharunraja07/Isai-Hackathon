import { Router } from 'express';
import { getAllUsers, getMe, login, register } from '../controllers/authController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);
router.get('/users', protect, authorizeRoles('Admin'), getAllUsers);

export default router;
