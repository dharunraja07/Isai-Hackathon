import Customer from '../models/Customer.js';
import Order from '../models/Order.js';
import {
  buildPaginationMeta,
  escapeRegex,
  isValidObjectId,
  parsePagination,
} from '../utils/apiHelpers.js';
import { validateCustomerInput } from '../validators/crmValidator.js';

export async function getCustomers(req, res, next) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.customerType) {
      filter.customerType = req.query.customerType;
    }

    if (req.query.search && req.query.search.trim()) {
      const regex = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { email: regex }, { address: regex }];
    }

    const [customers, total] = await Promise.all([
      Customer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Customer.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Customers retrieved successfully',
      data: {
        customers,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createCustomer(req, res, next) {
  try {
    const validation = validateCustomerInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const customer = await Customer.create(validation.data);

    return res.status(201).json({
      success: true,
      message: 'Customer created successfully',
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function getCustomerById(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID.',
        data: null,
      });
    }

    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found.',
        data: null,
      });
    }

    const orders = await Order.find({ customer: customer._id })
      .sort({ orderDate: -1 })
      .select('orderNumber totalAmount status paymentStatus orderDate expectedDeliveryDate items');

    return res.status(200).json({
      success: true,
      message: 'Customer details retrieved successfully',
      data: { customer, orders },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCustomer(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID.',
        data: null,
      });
    }

    const validation = validateCustomerInput(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.errors.join(' '),
        data: null,
      });
    }

    const customer = await Customer.findByIdAndUpdate(req.params.id, validation.data, {
      new: true,
      runValidators: true,
    });

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found.',
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Customer updated successfully',
      data: { customer },
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteCustomer(req, res, next) {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid customer ID.',
        data: null,
      });
    }

    const customer = await Customer.findById(req.params.id);
    if (!customer) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found.',
        data: null,
      });
    }

    const hasOrders = await Order.exists({ customer: customer._id });
    if (hasOrders) {
      return res.status(409).json({
        success: false,
        message: 'Cannot delete customer because they have existing orders.',
        data: null,
      });
    }

    await customer.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Customer deleted successfully',
      data: null,
    });
  } catch (error) {
    next(error);
  }
}
