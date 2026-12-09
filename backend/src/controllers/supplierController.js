import PurchaseOrder from '../models/PurchaseOrder.js';
import Supplier from '../models/Supplier.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { validateSupplierInput } from '../validators/inventoryValidator.js';

export async function getSuppliers(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { email: regex }, { address: regex }];
    }

    const [suppliers, total] = await Promise.all([
      Supplier.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Supplier.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Suppliers retrieved successfully',
      data: {
        suppliers,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createSupplier(req, res, next) {
  try {
    const validation = validateSupplierInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const supplier = await Supplier.create(validation.data);

    return res.status(201).json({
      success: true,
      message: 'Supplier created successfully',
      data: { supplier },
    });
  } catch (error) {
    next(error);
  }
}

export async function getSupplierById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid supplier ID.',
        data: null,
      });
    }

    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: 'Supplier not found.',
        data: null,
      });
    }

    const purchaseOrders = await PurchaseOrder.find({ supplier: supplier._id })
      .sort({ createdAt: -1 })
      .select('poNumber totalAmount status orderDate expectedDeliveryDate receivedAt items');

    return res.status(200).json({
      success: true,
      message: 'Supplier details retrieved successfully',
      data: { supplier, purchaseOrders },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSupplier(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid supplier ID.',
        data: null,
      });
    }

    const validation = validateSupplierInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const supplier = await Supplier.findByIdAndUpdate(req.params.id, validation.data, {
      new: true,
      runValidators: true,
    });

    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: 'Supplier not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Supplier updated successfully',
      data: { supplier },
    });
  } catch (error) {
    next(error);
  }
}
export async function deleteSupplier(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid supplier ID.',
        data: null,
      });
    }

    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return res.status(404).json({
        success: false,
        message: 'Supplier not found.',
        data: null,
      });
    }

    const linkedPurchaseOrder = await PurchaseOrder.exists({
      supplier: supplier._id,
    });

    if (linkedPurchaseOrder) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete this supplier because purchase orders are linked to it.',
        data: null,
      });
    }

    await Supplier.findByIdAndDelete(req.params.id);

    return res.status(200).json({
      success: true,
      message: 'Supplier deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
}
