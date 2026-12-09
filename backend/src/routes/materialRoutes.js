import { Router } from 'express';
import {
  adjustMaterialStock,
  createMaterial,
  getLowStockMaterials,
  getMaterialById,
  getMaterials,
  updateMaterial,
} from '../controllers/materialController.js';
import { authorizeRoles, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.get('/low-stock', getLowStockMaterials);
router.route('/').get(getMaterials).post(createMaterial);
router.get('/:id', getMaterialById);
router.put('/:id', updateMaterial);
router.post('/:id/adjust', adjustMaterialStock);

export default router;
