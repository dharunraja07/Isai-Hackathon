import Customer from '../models/Customer.js';
import Order, { ORDER_STATUSES, PAYMENT_STATUSES } from '../models/Order.js';
import Product from '../models/Product.js';
import Production from '../models/Production.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { validateOrderInput } from '../validators/crmValidator.js';

function generateOrderNumber() {
  const year = new Date().getFullYear();
  const timePart = String(Date.now()).slice(-5);
  const randPart = Math.floor(10 + Math.random() * 90);
  return `ORD-${year}-${timePart}${randPart}`;
}

async function buildValidatedOrderItems(rawItems, { requireActive = true } = {}) {
  const productIds = rawItems.map((item) => item.product);
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const validatedItems = [];
  let totalAmount = 0;

  for (const rawItem of rawItems) {
    const product = productMap.get(String(rawItem.product));
    if (!product) {
      const error = new Error(`Product not found: ${rawItem.product}`);
      error.statusCode = 400;
      throw error;
    }

    if (requireActive && !product.isActive) {
      const error = new Error(`Product "${product.name}" is inactive and cannot be ordered.`);
      error.statusCode = 400;
      throw error;
    }

    const quantity = Math.floor(Number(rawItem.quantity));
    if (!Number.isFinite(quantity) || quantity < 1) {
      const error = new Error(`Invalid quantity for product "${product.name}".`);
      error.statusCode = 400;
      throw error;
    }

    const unitPrice = product.sellingPrice;
    const subtotal = Number((quantity * unitPrice).toFixed(2));
    totalAmount += subtotal;

    validatedItems.push({
      product: product._id,
      productName: product.name,
      unit: product.unit,
      quantity,
      unitPrice,
      subtotal,
    });
  }

  return {
    items: validatedItems,
    totalAmount: Number(totalAmount.toFixed(2)),
  };
}

export async function getOrders(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.status) {
      filter.status = req.query.status;
    }

    if (req.query.paymentStatus) {
      filter.paymentStatus = req.query.paymentStatus;
    }

    if (req.query.customer && isValidObjectId(req.query.customer)) {
      filter.customer = req.query.customer;
    }

    if (req.query.startDate || req.query.endDate) {
      filter.orderDate = {};
      if (req.query.startDate) {
        const start = new Date(req.query.startDate);
        if (!Number.isNaN(start.getTime())) {
          filter.orderDate.$gte = start;
        }
      }
      if (req.query.endDate) {
        const end = new Date(req.query.endDate);
        if (!Number.isNaN(end.getTime())) {
          filter.orderDate.$lte = end;
        }
      }
      if (Object.keys(filter.orderDate).length === 0) {
        delete filter.orderDate;
      }
    }

    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      const matchingCustomers = await Customer.find({
        $or: [{ name: regex }, { phone: regex }],
      }).select('_id');
      const customerIds = matchingCustomers.map((c) => c._id);

      filter.$or = [{ orderNumber: regex }, { customer: { $in: customerIds } }];
    }

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('customer', 'name phone email customerType address')
        .populate('items.product', 'name sku image category')
        .sort({ orderDate: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Order.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Orders retrieved successfully',
      data: {
        orders,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createOrder(req, res, next) {
  try {
    const validation = validateOrderInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const { customer, items, orderDate, expectedDeliveryDate, notes, paymentStatus, priority } =
      validation.data;

    const rawClientRequestId =
      typeof req.body?.clientRequestId === 'string' && req.body.clientRequestId.trim()
        ? req.body.clientRequestId.trim()
        : undefined;

    if (rawClientRequestId) {
      const existingOrder = await Order.findOne({
        createdBy: req.user._id,
        clientRequestId: rawClientRequestId,
      })
        .populate('customer', 'name phone email customerType address')
        .populate('items.product', 'name sku image category');
      if (existingOrder) {
        return res.status(200).json({
          success: true,
          message: 'Order already created for this clientRequestId',
          data: { order: existingOrder, deduplicated: true },
        });
      }
    }

    const customerDoc = await Customer.findById(customer);
    if (!customerDoc) {
      return res.status(404).json({
        success: false,
        message: 'Selected customer not found.',
        data: null,
      });
    }

    const calculated = await buildValidatedOrderItems(items, { requireActive: true });

    const order = await Order.create({
      orderNumber: generateOrderNumber(),
      customer: customerDoc._id,
      items: calculated.items,
      totalAmount: calculated.totalAmount,
      orderDate,
      expectedDeliveryDate,
      notes,
      paymentStatus,
      priority,
      status: 'Pending',
      createdBy: req.user._id,
      ...(rawClientRequestId ? { clientRequestId: rawClientRequestId } : {}),
    });

    await order.populate([
      { path: 'customer', select: 'name phone email customerType address' },
      { path: 'items.product', select: 'name sku image category' },
    ]);

    return res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: { order },
    });
  } catch (error) {
    next(error);
  }
}

export async function getOrderById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID.',
        data: null,
      });
    }

    const order = await Order.findById(req.params.id)
      .populate('customer', 'name phone email customerType address')
      .populate('items.product', 'name category unit sellingPrice image')
      .populate('createdBy', 'name email role');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Order retrieved successfully',
      data: { order },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateOrder(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID.',
        data: null,
      });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found.',
        data: null,
      });
    }

    if (['Cancelled', 'Delivered', 'Completed', 'Shipped'].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: `Orders in '${order.status}' status cannot be edited.`,
        data: null,
      });
    }

    const validation = validateOrderInput(req.body, { isUpdate: true });
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    if (req.body.items !== undefined || req.body.customer !== undefined) {
      const hasActiveProduction = await Production.exists({
        order: order._id,
        status: { $ne: 'Cancelled' },
      });
      if (hasActiveProduction) {
        return res.status(409).json({
          success: false,
          message:
            'Cannot change customer or order items after a production plan has been created for this order.',
          data: null,
        });
      }
    }

    if (req.body.customer !== undefined) {
      const customerExists = await Customer.exists({ _id: validation.data.customer });
      if (!customerExists) {
        return res.status(404).json({
          success: false,
          message: 'Selected customer not found.',
          data: null,
        });
      }
      order.customer = validation.data.customer;
    }

    if (req.body.items !== undefined) {
      const calculated = await buildValidatedOrderItems(validation.data.items, {
        requireActive: false,
      });
      order.items = calculated.items;
      order.totalAmount = calculated.totalAmount;
    }

    if (req.body.orderDate !== undefined) {
      order.orderDate = validation.data.orderDate;
    }
    if (req.body.expectedDeliveryDate !== undefined) {
      order.expectedDeliveryDate = validation.data.expectedDeliveryDate;
    }
    if (req.body.notes !== undefined) {
      order.notes = validation.data.notes;
    }
    if (req.body.paymentStatus !== undefined) {
      order.paymentStatus = validation.data.paymentStatus;
    }
    if (req.body.priority !== undefined) {
      order.priority = validation.data.priority;
    }

    await order.save();
    await order.populate([
      { path: 'customer', select: 'name phone email customerType address' },
      { path: 'items.product', select: 'name sku image category' },
    ]);

    return res.status(200).json({
      success: true,
      message: 'Order updated successfully',
      data: { order },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateOrderStatus(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID.',
        data: null,
      });
    }

    const { status, paymentStatus } = req.body || {};

    if (!status && !paymentStatus) {
      return res.status(400).json({
        success: false,
        message: 'Provide status or paymentStatus to update.',
        data: null,
      });
    }

    if (status && !ORDER_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${ORDER_STATUSES.join(', ')}.`,
        data: null,
      });
    }

    if (paymentStatus && !PAYMENT_STATUSES.includes(paymentStatus)) {
      return res.status(400).json({
        success: false,
        message: `Payment status must be one of: ${PAYMENT_STATUSES.join(', ')}.`,
        data: null,
      });
    }

    const existingOrder = await Order.findById(req.params.id);
    if (!existingOrder) {
      return res.status(404).json({
        success: false,
        message: 'Order not found.',
        data: null,
      });
    }

    if (status) {
      if (['Delivered', 'Cancelled'].includes(existingOrder.status) && status !== existingOrder.status) {
        return res.status(400).json({
          success: false,
          message: `Cannot change order status once it is '${existingOrder.status}'.`,
          data: null,
        });
      }
      if (
        ['In Production', 'Quality Check', 'Completed'].includes(existingOrder.status) &&
        status === 'Pending'
      ) {
        return res.status(400).json({
          success: false,
          message: `Cannot revert order from '${existingOrder.status}' back to 'Pending'.`,
          data: null,
        });
      }
    }

    const updates = {};
    if (status) updates.status = status;
    if (paymentStatus) updates.paymentStatus = paymentStatus;

    const order = await Order.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    }).populate('customer', 'name phone email customerType address');

    return res.status(200).json({
      success: true,
      message: 'Order status updated successfully',
      data: { order },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteOrder(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID.',
        data: null,
      });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found.',
        data: null,
      });
    }

    const linkedProduction = await Production.exists({ order: order._id });
    if (linkedProduction) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete order because production plans are linked to it.',
        data: null,
      });
    }

    await order.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Order deleted successfully',
      data: null,
    });
  } catch (error) {
    next(error);
  }
}
