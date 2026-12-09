
import RawMaterial from '../models/RawMaterial.js';
import StockMovement from '../models/StockMovement.js';
import { recordStockAdjustment, recordStockIn, recordStockOut } from '../services/stockService.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { runWithTransaction } from '../utils/transactionHelper.js';
import { validateMaterialInput } from '../validators/inventoryValidator.js';
import { emitInventoryUpdated } from '../socket/socketServer.js';

export async function getMaterials(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.category) {
      filter.category = req.query.category;
    }

    if (req.query.lowStock === 'true') {
      filter.$expr = { $lte: ['$availableStock', '$minimumStock'] };
    }

    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { category: regex }];
    }

    const [materials, total, categories, allMetrics] = await Promise.all([
      RawMaterial.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      RawMaterial.countDocuments(filter),
      RawMaterial.distinct('category'),
      RawMaterial.aggregate([
        {
          $group: {
            _id: null,
            totalMaterials: { $sum: 1 },
            totalInventoryValue: {
              $sum: { $multiply: ['$availableStock', '$unitCost'] },
            },
            lowStockCount: {
              $sum: {
                $cond: [{ $lte: ['$availableStock', '$minimumStock'] }, 1, 0],
              },
            },
          },
        },
      ]),
    ]);

    const summary = allMetrics[0] || {
      totalMaterials: 0,
      totalInventoryValue: 0,
      lowStockCount: 0,
    };

    return res.status(200).json({
      success: true,
      message: 'Raw materials retrieved successfully',
      data: {
        materials,
        categories: categories.sort(),
        summary: {
          totalMaterials: summary.totalMaterials,
          lowStockCount: summary.lowStockCount,
          totalInventoryValue: Number((summary.totalInventoryValue || 0).toFixed(2)),
        },
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMaterialById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid raw material ID.',
        data: null,
      });
    }

    const material = await RawMaterial.findById(req.params.id);
    if (!material) {
      return res.status(404).json({
        success: false,
        message: 'Raw material not found.',
        data: null,
      });
    }

    const recentMovements = await StockMovement.find({ material: material._id })
      .populate('createdBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(20);

    return res.status(200).json({
      success: true,
      message: 'Raw material retrieved successfully',
      data: {
        material,
        recentMovements,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getLowStockMaterials(req, res, next) {
  try {
    const materials = await RawMaterial.find({
      $expr: { $lte: ['$availableStock', '$minimumStock'] },
    }).sort({ availableStock: 1 });

    return res.status(200).json({
      success: true,
      message: 'Low-stock materials retrieved successfully',
      data: {
        materials,
        count: materials.length,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createMaterial(req, res, next) {
  try {
    const validation = validateMaterialInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { name, category, unit, availableStock, minimumStock, unitCost } = validation.data;

    const material = await runWithTransaction(async (session) => {
      const [created] = await RawMaterial.create(
        [{ name, category, unit, availableStock, minimumStock, unitCost }],
        session ? { session } : {}
      );

      if (availableStock > 0) {
        await StockMovement.create(
          [
            {
              material: created._id,
              movementType: 'IN',
              quantity: availableStock,
              previousStock: 0,
              newStock: availableStock,
              referenceId: String(created._id),
              referenceType: 'OpeningStock',
              reason: 'Initial opening stock',
              createdBy: req.user._id,
            },
          ],
          session ? { session } : {}
        );
      }

      return created;
    });

    emitInventoryUpdated();

    return res.status(201).json({
      success: true,
      message: 'Raw material created successfully',
      data: { material },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMaterial(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid material ID.',
        data: null,
      });
    }

    const validation = validateMaterialInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { name, category, unit, availableStock, minimumStock, unitCost } = validation.data;

    const { material: updatedMaterial, stockChanged } = await runWithTransaction(async (session) => {
      const existing = await RawMaterial.findById(req.params.id).session(session);
      if (!existing) {
        const error = new Error('Raw material not found.');
        error.statusCode = 404;
        throw error;
      }

      const stockChanged =
        req.body.availableStock !== undefined &&
        Number(existing.availableStock) !== Number(availableStock);

      existing.name = name;
      existing.category = category;
      existing.unit = unit;
      existing.minimumStock = minimumStock;
      existing.unitCost = unitCost;
      await existing.save(session ? { session } : {});

      if (stockChanged) {
        const result = await recordStockAdjustment({
          materialId: existing._id,
          newStockLevel: availableStock,
          reason:
            typeof req.body.reason === 'string' && req.body.reason.trim()
              ? req.body.reason.trim()
              : 'Manual stock update via material edit',
          referenceId: String(existing._id),
          referenceType: 'ManualAdjustment',
          userId: req.user._id,
          session,
        });

        return { material: result.material, stockChanged: true };
      }

      return { material: existing, stockChanged: false };
    });

    if (stockChanged) {
      emitInventoryUpdated();
    }

    return res.status(200).json({
      success: true,
      message: 'Raw material updated successfully',
      data: { material: updatedMaterial },
    });
  } catch (error) {
    next(error);
  }
}

export async function adjustMaterialStock(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid material ID.',
        data: null,
      });
    }

    const { movementType, quantity, newStock, reason } = req.body || {};
    const trimmedReason =
      typeof reason === 'string' && reason.trim() ? reason.trim() : 'Manual stock adjustment';

    const result = await runWithTransaction(async (session) => {
      if (movementType === 'IN') {
        return recordStockIn({
          materialId: req.params.id,
          quantity: Number(quantity),
          reason: trimmedReason,
          referenceType: 'ManualAdjustment',
          userId: req.user._id,
          session,
        });
      }

      if (movementType === 'OUT') {
        return recordStockOut({
          materialId: req.params.id,
          quantity: Number(quantity),
          reason: trimmedReason,
          referenceType: 'ManualAdjustment',
          userId: req.user._id,
          session,
        });
      }

      if (movementType === 'ADJUSTMENT' || newStock !== undefined) {
        return recordStockAdjustment({
          materialId: req.params.id,
          newStockLevel: Number(newStock !== undefined ? newStock : quantity),
          reason: trimmedReason,
          referenceType: 'ManualAdjustment',
          userId: req.user._id,
          session,
        });
      }

      const error = new Error('movementType must be IN, OUT, or ADJUSTMENT.');
      error.statusCode = 400;
      throw error;
    });

    emitInventoryUpdated();

    return res.status(200).json({
      success: true,
      message: 'Stock updated successfully',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
