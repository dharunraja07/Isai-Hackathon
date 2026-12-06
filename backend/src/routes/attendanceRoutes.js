import { Router } from 'express';
import { getAttendance, markAttendance } from '../controllers/attendanceController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/', authorizeRoles('Admin', 'Manager', 'Artisan'), getAttendance);
router.post('/', authorizeRoles('Admin', 'Manager'), markAttendance);

export default router;
