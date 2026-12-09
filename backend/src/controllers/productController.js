import { v2 as cloudinary } from 'cloudinary';
import { getCloudinaryConfig, isCloudinaryConfigured } from '../config/cloudinary.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { validateProductInput } from '../validators/crmValidator.js';

export async function generateNextProductSku() {
  const existing = await Product.find({ sku: /^KTV-\d+$/i }).select('sku').lean();
  let maxNum = 0;
  for (const row of existing) {
    const match = row.sku.match(/^KTV-(\d+)$/i);
    const num = match ? Number.parseInt(match[1], 10) : 0;
    if (Number.isFinite(num) && num > maxNum) {
      maxNum = num;
    }
  }
  return `KTV-${String(maxNum + 1).padStart(3, '0')}`;
}

export async function getNextProductSku(req, res, next) {
  try {
    const sku = await generateNextProductSku();
    return res.status(200).json({
      success: true,
      message: 'Next SKU generated successfully',
      data: { sku },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProducts(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.category) {
      filter.category = req.query.category;
    }

    if (req.query.isActive === 'true' || req.query.isActive === 'false') {
      filter.isActive = req.query.isActive === 'true';
    }

    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { category: regex }, { description: regex }];
    }

    const [products, total, categories] = await Promise.all([
      Product.find(filter)
        .populate('materialRecipe.material', 'name unit availableStock unitCost')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter),
      Product.distinct('category'),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Products retrieved successfully',
      data: {
        products,
        categories: categories.sort(),
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createProduct(req, res, next) {
  try {
    const validation = validateProductInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    if (!validation.data.sku) {
      validation.data.sku = await generateNextProductSku();
    }

    const product = await Product.create(validation.data);
    await product.populate('materialRecipe.material', 'name unit availableStock unitCost');

    return res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: { product },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID.',
        data: null,
      });
    }

    const product = await Product.findById(req.params.id).populate(
      'materialRecipe.material',
      'name unit availableStock unitCost'
    );
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Product retrieved successfully',
      data: { product },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProduct(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID.',
        data: null,
      });
    }

    const validation = validateProductInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const product = await Product.findByIdAndUpdate(req.params.id, validation.data, {
      new: true,
      runValidators: true,
    }).populate('materialRecipe.material', 'name unit availableStock unitCost');

    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      data: { product },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID.',
        data: null,
      });
    }

    const product = await Product.findById(req.params.id).populate(
      'materialRecipe.material',
      'name unit availableStock unitCost'
    );
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found.',
        data: null,
      });
    }

    const usedInOrder = await Order.exists({ 'items.product': product._id });
    if (usedInOrder) {
      product.isActive = false;
      await product.save();
      return res.status(200).json({
        success: true,
        message: 'Product is used in existing orders and was deactivated instead of deleted.',
        data: { product, deactivated: true },
      });
    }

    await product.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Product deleted successfully',
      data: { deactivated: false },
    });
  } catch (error) {
    next(error);
  }
}

export async function uploadProductImage(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please attach an image file.',
        data: null,
      });
    }

    if (!isCloudinaryConfigured()) {
      return res.status(400).json({
        success: false,
        message:
          'Cloudinary is not configured in backend/.env. Add CLOUDINARY_* keys or paste an image URL.',
        data: null,
      });
    }

    cloudinary.config(getCloudinaryConfig());

    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        { folder: 'artisan-erp/products' },
        (error, uploaded) => {
          if (error) reject(error);
          else resolve(uploaded);
        }
      );
      uploadStream.end(req.file.buffer);
    });

    return res.status(200).json({
      success: true,
      message: 'Product image uploaded successfully',
      data: { imageUrl: result.secure_url },
    });
  } catch (error) {
    next(error);
  }
}
