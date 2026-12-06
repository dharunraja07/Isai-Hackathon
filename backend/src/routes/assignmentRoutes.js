import { Router } from 'express';
import {
  createAssignment,
  getAssignments,
  updateAssignmentProgress,
} from '../controllers/assignmentController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/', authorizeRoles('Admin', 'Manager', 'Artisan'), getAssignments);
router.post('/', authorizeRoles('Admin', 'Manager'), createAssignment);
router.patch('/:id/progress', authorizeRoles('Admin', 'Manager', 'Artisan'), updateAssignmentProgress);

export default router;
