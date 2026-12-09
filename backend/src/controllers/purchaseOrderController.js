
import PurchaseOrder, { PURCHASE_STATUSES } from '../models/PurchaseOrder.js';
import RawMaterial from '../models/RawMaterial.js';
import Supplier from '../models/Supplier.js';
import { recordStockIn } from '../services/stockService.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { runWithTransaction } from '../utils/transactionHelper.js';
import { validatePurchaseOrderInput } from '../validators/inventoryValidator.js';
import { emitInventoryUpdated } from '../socket/socketServer.js';

function generatePoNumber() {
  const year = new Date().getFullYear();
  const timePart = String(Date.now()).slice(-5);
  const randPart = Math.floor(10 + Math.random() * 90);
  return `PO-${year}-${timePart}${randPart}`;
}

export async function getPurchaseOrders(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.status) {
      filter.status = req.query.status;
    }

    if (req.query.supplier && isValidObjectId(req.query.supplier)) {
      filter.supplier = req.query.supplier;
    }

    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      const suppliers = await Supplier.find({ name: regex }).select('_id');
      filter.$or = [{ poNumber: regex }, { supplier: { $in: suppliers.map((s) => s._id) } }];
    }

    const [purchaseOrders, total] = await Promise.all([
      PurchaseOrder.find(filter)
        .populate('supplier', 'name phone email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      PurchaseOrder.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Purchase orders retrieved successfully',
      data: {
        purchaseOrders,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getPurchaseOrderById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid purchase order ID.',
        data: null,
      });
    }

    const purchaseOrder = await PurchaseOrder.findById(req.params.id)
      .populate('supplier', 'name phone email address materialsSupplied')
      .populate('items.material', 'name unit availableStock minimumStock')
      .populate('createdBy', 'name role');

    if (!purchaseOrder) {
      return res.status(404).json({
        success: false,
        message: 'Purchase order not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Purchase order retrieved successfully',
      data: { purchaseOrder },
    });
  } catch (error) {
    next(error);
  }
}

export async function createPurchaseOrder(req, res, next) {
  try {
    const validation = validatePurchaseOrderInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { supplier, items, orderDate, expectedDeliveryDate, notes } = validation.data;

    const rawClientRequestId =
      typeof req.body?.clientRequestId === 'string' && req.body.clientRequestId.trim()
        ? req.body.clientRequestId.trim()
        : undefined;

    if (rawClientRequestId) {
      const existingPo = await PurchaseOrder.findOne({
        createdBy: req.user._id,
        clientRequestId: rawClientRequestId,
      }).populate('supplier', 'name phone email');
      if (existingPo) {
        return res.status(200).json({
          success: true,
          message: 'Purchase order already created for this clientRequestId',
          data: { purchaseOrder: existingPo, deduplicated: true },
        });
      }
    }

    const supplierDoc = await Supplier.findById(supplier);
    if (!supplierDoc) {
      return res.status(404).json({
        success: false,
        message: 'Selected supplier not found.',
        data: null,
      });
    }

    const materialIds = items.map((item) => item.material);
    const materials = await RawMaterial.find({ _id: { $in: materialIds } });
    const materialMap = new Map(materials.map((m) => [m._id.toString(), m]));

    const validatedItems = [];
    let totalAmount = 0;

    for (const rawItem of items) {
      const materialDoc = materialMap.get(String(rawItem.material));
      if (!materialDoc) {
        return res.status(404).json({
          success: false,
          message: `Raw material not found: ${rawItem.material}`,
          data: null,
        });
      }

      const quantity = Number(rawItem.quantity);
      const unitCost =
        rawItem.unitCost !== undefined && rawItem.unitCost !== ''
          ? Number(rawItem.unitCost)
          : materialDoc.unitCost;
      const subtotal = Number((quantity * unitCost).toFixed(2));
      totalAmount += subtotal;

      validatedItems.push({
        material: materialDoc._id,
        materialName: materialDoc.name,
        unit: materialDoc.unit,
        quantity,
        receivedQuantity: 0,
        unitCost,
        subtotal,
      });
    }

    const initialStatus =
      req.body.status && ['Pending', 'Ordered'].includes(req.body.status)
        ? req.body.status
        : 'Ordered';

    const purchaseOrder = await PurchaseOrder.create({
      poNumber: generatePoNumber(),
      supplier: supplierDoc._id,
      items: validatedItems,
      totalAmount: Number(totalAmount.toFixed(2)),
      orderDate,
      expectedDeliveryDate,
      status: initialStatus,
      notes,
      createdBy: req.user._id,
      ...(rawClientRequestId ? { clientRequestId: rawClientRequestId } : {}),
    });

    await purchaseOrder.populate('supplier', 'name phone email');

    return res.status(201).json({
      success: true,
      message: 'Purchase order created successfully',
      data: { purchaseOrder },
    });
  } catch (error) {
    next(error);
  }
}

export async function updatePurchaseOrderStatus(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid purchase order ID.',
        data: null,
      });
    }

    const { status } = req.body || {};
    if (!PURCHASE_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${PURCHASE_STATUSES.join(', ')}.`,
        data: null,
      });
    }

    if (status === 'Received' || status === 'Partially Received') {
      return res.status(400).json({
        success: false,
        message: 'Use the receive endpoint to receive purchase order materials and update stock.',
        data: null,
      });
    }

    const po = await PurchaseOrder.findById(req.params.id);
    if (!po) {
      return res.status(404).json({
        success: false,
        message: 'Purchase order not found.',
        data: null,
      });
    }

    if (['Received', 'Partially Received'].includes(po.status)) {
      return res.status(409).json({
        success: false,
        message: `Cannot change status of a purchase order that is already ${po.status}.`,
        data: null,
      });
    }

    po.status = status;
    await po.save();
    await po.populate('supplier', 'name phone email');

    return res.status(200).json({
      success: true,
      message: 'Purchase order status updated',
      data: { purchaseOrder: po },
    });
  } catch (error) {
    next(error);
  }
}

export async function receivePurchaseOrder(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid purchase order ID.',
        data: null,
      });
    }

    const incomingItems = Array.isArray(req.body?.items) ? req.body.items : null;

    const updatedPo = await runWithTransaction(async (session) => {
      const po = await PurchaseOrder.findById(req.params.id).session(session);
      if (!po) {
        const error = new Error('Purchase order not found.');
        error.statusCode = 404;
        throw error;
      }

      if (po.status === 'Received') {
        const error = new Error('Purchase order has already been fully received.');
        error.statusCode = 409;
        throw error;
      }

      if (po.status === 'Cancelled') {
        const error = new Error('Cancelled purchase order cannot be received.');
        error.statusCode = 400;
        throw error;
      }

      const incomingMap = incomingItems
        ? new Map(incomingItems.map((i) => [String(i.material), Number(i.receiveQuantity)]))
        : null;

      let receivedAny = false;

      for (const item of po.items) {
        const remaining = Number((item.quantity - item.receivedQuantity).toFixed(3));
        if (remaining <= 0) continue;

        let qtyToReceive = remaining;
        if (incomingMap) {
          if (!incomingMap.has(String(item.material))) continue;
          qtyToReceive = incomingMap.get(String(item.material));
          if (!Number.isFinite(qtyToReceive) || qtyToReceive <= 0) {
            const error = new Error(
              `Receive quantity for "${item.materialName}" must be greater than 0.`
            );
            error.statusCode = 400;
            throw error;
          }
          if (qtyToReceive > remaining) {
            const error = new Error(
              `Cannot receive ${qtyToReceive} ${item.unit} of "${item.materialName}". Remaining ordered quantity is ${remaining} ${item.unit}.`
            );
            error.statusCode = 400;
            throw error;
          }
        }

        await recordStockIn({
          materialId: item.material,
          quantity: qtyToReceive,
          reason: `Received from ${po.poNumber}`,
          referenceId: po.poNumber,
          referenceType: 'PurchaseOrder',
          userId: req.user._id,
          session,
        });

        item.receivedQuantity = Number((item.receivedQuantity + qtyToReceive).toFixed(3));
        receivedAny = true;
      }

      if (!receivedAny) {
        const error = new Error('No pending quantities specified to receive.');
        error.statusCode = 400;
        throw error;
      }

      const allReceived = po.items.every((item) => item.receivedQuantity >= item.quantity);
      po.status = allReceived ? 'Received' : 'Partially Received';
      if (allReceived) {
        po.receivedAt = new Date();
      }

      await po.save(session ? { session } : {});
      return po;
    });

    emitInventoryUpdated();

    await updatedPo.populate('supplier', 'name phone email');

    return res.status(200).json({
      success: true,
      message:
        updatedPo.status === 'Received'
          ? 'Purchase order fully received and stock updated'
          : 'Partial purchase order received and stock updated',
      data: { purchaseOrder: updatedPo },
    });
  } catch (error) {
    next(error);
  }
}
