import { Router } from 'express';
import multer from 'multer';
import {
  createProduct,
  deleteProduct,
  getNextProductSku,
  getProductById,
  getProducts,
  updateProduct,
  uploadProductImage,
} from '../controllers/productController.js';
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

router.use(protect, authorizeRoles('Admin', 'Manager'));

router.get('/next-sku', getNextProductSku);
router.post('/upload-image', upload.single('image'), uploadProductImage);
router.route('/').get(getProducts).post(createProduct);
router.route('/:id').get(getProductById).put(updateProduct).delete(deleteProduct);

export default router;
