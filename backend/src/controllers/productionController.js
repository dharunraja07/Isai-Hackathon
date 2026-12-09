
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Production from '../models/Production.js';
import QualityCheck from '../models/QualityCheck.js';
import RawMaterial from '../models/RawMaterial.js';
import WorkAssignment from '../models/WorkAssignment.js';
import { recordStockIn, recordStockOut } from '../services/stockService.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { runWithTransaction } from '../utils/transactionHelper.js';
import {
  validateProductionInput,
  validateProductionStatusInput,
} from '../validators/productionValidator.js';
import { emitInventoryUpdated } from '../socket/socketServer.js';

const VALID_PRODUCTION_TRANSITIONS = {
  Planned: ['Materials Pending', 'Ready', 'Cancelled'],
  'Materials Pending': ['Ready', 'Cancelled'],
  Ready: ['In Progress', 'Cancelled'],
  'In Progress': ['Quality Check', 'Cancelled'],
  'Quality Check': ['Cancelled'],
  Completed: [],
  Cancelled: [],
};

function generatePlanNumber() {
  const year = new Date().getFullYear();
  const timePart = String(Date.now()).slice(-5);
  const randPart = Math.floor(10 + Math.random() * 90);
  return `PRD-${year}-${timePart}${randPart}`;
}

function roundQty(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

async function computeMaterialAvailability(requirements, session = null) {
  if (!requirements.length) {
    return { items: [], shortages: [], allAvailable: true };
  }

  const materialIds = requirements.map((r) => r.material);
  const materials = await RawMaterial.find({ _id: { $in: materialIds } }).session(session);
  const materialMap = new Map(materials.map((m) => [m._id.toString(), m]));

  const items = [];
  const shortages = [];

  for (const reqItem of requirements) {
    const mat = materialMap.get(String(reqItem.material));
    const availableStock = mat ? roundQty(mat.availableStock) : 0;
    const requiredQuantity = roundQty(reqItem.requiredQuantity);
    const shortageQuantity = roundQty(Math.max(0, requiredQuantity - availableStock));

    const row = {
      material: reqItem.material,
      materialName: mat?.name || reqItem.materialName,
      unit: mat?.unit || reqItem.unit,
      unitCost: mat?.unitCost || 0,
      requiredQuantity,
      availableStock,
      shortageQuantity,
      isSufficient: shortageQuantity === 0,
    };

    items.push(row);
    if (shortageQuantity > 0) {
      shortages.push({
        material: row.material,
        materialName: row.materialName,
        unit: row.unit,
        requiredQuantity: row.requiredQuantity,
        availableStock: row.availableStock,
        recommendedOrderQuantity: shortageQuantity,
        estimatedCost: Number((shortageQuantity * row.unitCost).toFixed(2)),
      });
    }
  }

  return {
    items,
    shortages,
    allAvailable: shortages.length === 0,
  };
}

export async function getProductions(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.status) {
      filter.status = req.query.status;
    }

    if (req.query.order && isValidObjectId(req.query.order)) {
      filter.order = req.query.order;
    }

    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      const matchingProducts = await Product.find({ name: regex }).select('_id');
      const matchingOrders = await Order.find({ orderNumber: regex }).select('_id');
      filter.$or = [
        { planNumber: regex },
        { product: { $in: matchingProducts.map((p) => p._id) } },
        { order: { $in: matchingOrders.map((o) => o._id) } },
      ];
    }

    const [productions, total] = await Promise.all([
      Production.find(filter)
        .populate({
          path: 'order',
          select: 'orderNumber status expectedDeliveryDate customer',
          populate: { path: 'customer', select: 'name' },
        })
        .populate('product', 'name category unit image sku')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Production.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Production plans retrieved successfully',
      data: {
        productions,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createProduction(req, res, next) {
  try {
    const validation = validateProductionInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { order, product, plannedQuantity, startDate, expectedEndDate } = validation.data;

    const [orderDoc, productDoc] = await Promise.all([
      Order.findById(order),
      Product.findById(product).populate('materialRecipe.material', 'name unit availableStock unitCost'),
    ]);

    if (!orderDoc) {
      return res.status(404).json({
        success: false,
        message: 'Order not found.',
        data: null,
      });
    }

    if (orderDoc.status === 'Pending' || orderDoc.status === 'Cancelled') {
      return res.status(400).json({
        success: false,
        message: `Cannot create a production plan for a ${orderDoc.status} order. Confirm the order first.`,
        data: null,
      });
    }

    if (!productDoc) {
      return res.status(404).json({
        success: false,
        message: 'Product not found.',
        data: null,
      });
    }

    const orderedQtyForProduct = orderDoc.items
      .filter((item) => String(item.product) === String(productDoc._id))
      .reduce((sum, item) => sum + item.quantity, 0);

    if (orderedQtyForProduct === 0) {
      return res.status(400).json({
        success: false,
        message: `Product "${productDoc.name}" is not part of order ${orderDoc.orderNumber}.`,
        data: null,
      });
    }

    const existingPlans = await Production.find({
      order: orderDoc._id,
      product: productDoc._id,
      status: { $ne: 'Cancelled' },
    }).select('plannedQuantity');

    const alreadyPlanned = existingPlans.reduce((sum, p) => sum + p.plannedQuantity, 0);
    if (alreadyPlanned + plannedQuantity > orderedQtyForProduct) {
      return res.status(400).json({
        success: false,
        message: `Total planned quantity (${alreadyPlanned + plannedQuantity}) exceeds ordered quantity (${orderedQtyForProduct} ${productDoc.unit}).`,
        data: null,
      });
    }

    const recipeMap = new Map();
    for (const entry of productDoc.materialRecipe || []) {
      if (!entry.material) continue;
      const matId = String(entry.material._id || entry.material);
      const prev = recipeMap.get(matId);
      const addQty = roundQty(entry.quantityPerUnit * plannedQuantity);
      if (prev) {
        prev.requiredQuantity = roundQty(prev.requiredQuantity + addQty);
      } else {
        recipeMap.set(matId, {
          material: entry.material._id || entry.material,
          materialName: entry.material.name || 'Raw Material',
          unit: entry.material.unit || 'unit',
          requiredQuantity: addQty,
        });
      }
    }

    const materialRequirements = Array.from(recipeMap.values());
    const availability = await computeMaterialAvailability(materialRequirements);

    const initialStatus = availability.allAvailable ? 'Ready' : 'Materials Pending';

    const production = await Production.create({
      planNumber: generatePlanNumber(),
      order: orderDoc._id,
      product: productDoc._id,
      plannedQuantity,
      completedQuantity: 0,
      startDate,
      expectedEndDate,
      status: initialStatus,
      materialRequirements,
      materialsConsumed: false,
      history: [
        {
          status: initialStatus,
          note: availability.allAvailable
            ? 'Production plan created. All required materials are in stock.'
            : `Production plan created with ${availability.shortages.length} material shortage(s).`,
          updatedBy: req.user._id,
          updatedAt: new Date(),
        },
      ],
      createdBy: req.user._id,
    });

    if (!availability.allAvailable && orderDoc.status === 'Confirmed') {
      orderDoc.status = 'Material Procurement';
      await orderDoc.save();
    }

    await production.populate([
      {
        path: 'order',
        select: 'orderNumber status expectedDeliveryDate customer',
        populate: { path: 'customer', select: 'name' },
      },
      { path: 'product', select: 'name category unit' },
    ]);

    return res.status(201).json({
      success: true,
      message: 'Production plan created successfully',
      data: {
        production,
        materialAnalysis: availability,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductionById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid production plan ID.',
        data: null,
      });
    }

    const production = await Production.findById(req.params.id)
      .populate({
        path: 'order',
        select: 'orderNumber status expectedDeliveryDate customer',
        populate: { path: 'customer', select: 'name phone' },
      })
      .populate('product', 'name category unit sellingPrice image sku')
      .populate('history.updatedBy', 'name role');

    if (!production) {
      return res.status(404).json({
        success: false,
        message: 'Production plan not found.',
        data: null,
      });
    }

    const [materialAnalysis, assignments] = await Promise.all([
      computeMaterialAvailability(production.materialRequirements),
      WorkAssignment.find({ production: production._id })
        .populate('artisan', 'name phone skills paymentType photo artisanCode')
        .sort({ createdAt: -1 }),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Production plan details retrieved',
      data: {
        production,
        materialAnalysis,
        assignments,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProductionStatus(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid production plan ID.',
        data: null,
      });
    }

    const validation = validateProductionStatusInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { status, note } = validation.data;

    const result = await runWithTransaction(async (session) => {
      let inventoryChanged = false;

      const production = await Production.findById(req.params.id).session(session);
      if (!production) {
        const error = new Error('Production plan not found.');
        error.statusCode = 404;
        throw error;
      }

      if (production.status === 'Cancelled') {
        const error = new Error('Cancelled production plans cannot be modified or processed.');
        error.statusCode = 400;
        throw error;
      }

      if (production.status === 'Completed') {
        const error = new Error('Completed production plans cannot be changed.');
        error.statusCode = 400;
        throw error;
      }

      if (status === production.status) {
        const error = new Error(`Production plan is already in '${status}' status.`);
        error.statusCode = 400;
        throw error;
      }

      if (status === 'Completed') {
        const checks = await QualityCheck.find({ production: production._id })
          .select('inspectionType inspectedQuantity acceptedQuantity reworkQuantity reworkInspectedQuantity reworkStatus')
          .session(session);

        const totalInitialInspected = checks
          .filter((c) => c.inspectionType !== 'Rework')
          .reduce((sum, c) => sum + c.inspectedQuantity, 0);

        const openRework = checks.reduce((sum, c) => {
          if (['Pending Rework', 'In Rework'].includes(c.reworkStatus)) {
            return sum + Math.max(0, c.reworkQuantity - (c.reworkInspectedQuantity || 0));
          }
          return sum;
        }, 0);

        if (
          production.status !== 'Quality Check' ||
          totalInitialInspected < production.plannedQuantity ||
          openRework > 0
        ) {
          const error = new Error(
            'Production cannot be marked Completed until all planned units are inspected and any pending rework is resolved.'
          );
          error.statusCode = 400;
          throw error;
        }
      } else {
        const allowedNext = VALID_PRODUCTION_TRANSITIONS[production.status] || [];
        if (!allowedNext.includes(status)) {
          const error = new Error(
            `Invalid status transition from '${production.status}' to '${status}'. Allowed next stages: ${allowedNext.join(', ') || 'none'}.`
          );
          error.statusCode = 400;
          throw error;
        }
      }

      if (production.completedQuantity > production.plannedQuantity) {
        const error = new Error('Completed quantity cannot exceed planned quantity.');
        error.statusCode = 400;
        throw error;
      }

      if (status === 'Quality Check' && production.completedQuantity < production.plannedQuantity) {
        const error = new Error(
          `Cannot move to Quality Check before production work is completed (${production.completedQuantity}/${production.plannedQuantity} units finished).`
        );
        error.statusCode = 400;
        throw error;
      }

      const needsMaterialConsumption =
        status === 'In Progress' &&
        !production.materialsConsumed &&
        production.materialRequirements.length > 0;

      if (status === 'Ready' || status === 'In Progress') {
        if (!production.materialsConsumed) {
          const availability = await computeMaterialAvailability(
            production.materialRequirements,
            session
          );

          if (!availability.allAvailable) {
            const shortageSummary = availability.shortages
              .map((s) => `${s.materialName} (need ${s.recommendedOrderQuantity} ${s.unit} more)`)
              .join(', ');
            const error = new Error(
              `Insufficient raw materials to proceed: ${shortageSummary}.`
            );
            error.statusCode = 400;
            throw error;
          }
        }

        if (needsMaterialConsumption) {
          // Atomic single-consumption guard against concurrent requests
          const claimed = await Production.findOneAndUpdate(
            { _id: production._id, materialsConsumed: false },
            { $set: { materialsConsumed: true, materialsConsumedAt: new Date() } },
            { session, new: true }
          );

          if (claimed) {
            try {
              for (const reqItem of production.materialRequirements) {
                if (reqItem.requiredQuantity <= 0) continue;
                await recordStockOut({
                  materialId: reqItem.material,
                  quantity: reqItem.requiredQuantity,
                  reason: `Material consumed for production ${production.planNumber}`,
                  referenceId: production.planNumber,
                  referenceType: 'Production',
                  userId: req.user._id,
                  session,
                });
              }

              inventoryChanged = true;
              production.materialsConsumed = true;
              production.materialsConsumedAt = claimed.materialsConsumedAt;
            } catch (consumeErr) {
              if (!session) {
                await Production.findByIdAndUpdate(production._id, {
                  $set: { materialsConsumed: false, materialsConsumedAt: null },
                });
              }
              throw consumeErr;
            }
          }
        }
      }

      if (status === 'Cancelled' && production.materialsConsumed && production.materialRequirements.length > 0) {
        for (const reqItem of production.materialRequirements) {
          if (reqItem.requiredQuantity <= 0) continue;
          await recordStockIn({
            materialId: reqItem.material,
            quantity: reqItem.requiredQuantity,
            reason: `Material refunded due to cancellation of ${production.planNumber}`,
            referenceId: production.planNumber,
            referenceType: 'ProductionCancellation',
            userId: req.user._id,
            session,
          });
        }

        inventoryChanged = true;
        production.materialsConsumed = false;
        production.materialsConsumedAt = null;
      }

      production.status = status;
      production.history.push({
        status,
        note: note || `Status updated to ${status}`,
        updatedBy: req.user._id,
        updatedAt: new Date(),
      });

      await production.save(session ? { session } : {});

      const orderDoc = await Order.findById(production.order).session(session);
      if (orderDoc && !['Delivered', 'Cancelled'].includes(orderDoc.status)) {
        if (
          status === 'In Progress' &&
          ['Confirmed', 'Processing', 'Material Procurement'].includes(orderDoc.status)
        ) {
          orderDoc.status = 'In Production';
          await orderDoc.save(session ? { session } : {});
        } else if (status === 'Quality Check') {
          const siblingPlans = await Production.find({
            order: orderDoc._id,
            status: { $ne: 'Cancelled' },
          })
            .select('status')
            .session(session);

          const allAtQcOrDone =
            siblingPlans.length > 0 &&
            siblingPlans.every((p) => ['Quality Check', 'Completed'].includes(p.status));

          if (allAtQcOrDone && orderDoc.status === 'In Production') {
            orderDoc.status = 'Quality Check';
            await orderDoc.save(session ? { session } : {});
          }
        }
      }

      return { production, inventoryChanged };
    });

    const { production: updated, inventoryChanged } = result;

    if (inventoryChanged) {
      emitInventoryUpdated();
    }

    await updated.populate([
      {
        path: 'order',
        select: 'orderNumber status expectedDeliveryDate customer',
        populate: { path: 'customer', select: 'name' },
      },
      { path: 'product', select: 'name category unit' },
    ]);

    return res.status(200).json({
      success: true,
      message: `Production status updated to ${updated.status}`,
      data: { production: updated },
    });
  } catch (error) {
    next(error);
  }
}
