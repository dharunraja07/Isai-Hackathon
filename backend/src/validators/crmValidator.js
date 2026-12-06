import { CUSTOMER_TYPES } from '../models/Customer.js';
import { ORDER_PRIORITIES, ORDER_STATUSES, PAYMENT_STATUSES } from '../models/Order.js';
import { isValidObjectId } from '../utils/apiHelpers.js';

export function validateCustomerInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const customerType =
    typeof body.customerType === 'string' && body.customerType.trim()
      ? body.customerType.trim()
      : 'Retail';

  if (name.length < 2) {
    errors.push('Customer name must be at least 2 characters.');
  }
  if (!phone || phone.length < 7) {
    errors.push('A valid phone number is required.');
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('Please provide a valid email address.');
  }
  if (!CUSTOMER_TYPES.includes(customerType)) {
    errors.push(`Customer type must be one of: ${CUSTOMER_TYPES.join(', ')}.`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { name, phone, email, address, customerType },
  };
}

export function validateProductInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const sku = typeof body.sku === 'string' ? body.sku.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const unit = typeof body.unit === 'string' && body.unit.trim() ? body.unit.trim() : 'piece';
  const image = typeof body.image === 'string' ? body.image.trim() : '';
  const gallery = Array.isArray(body.gallery)
    ? body.gallery.map((g) => String(g).trim()).filter(Boolean)
    : [];
  const sellingPrice = Number(body.sellingPrice);
  const estimatedProductionHours =
    body.estimatedProductionHours !== undefined && body.estimatedProductionHours !== ''
      ? Number(body.estimatedProductionHours)
      : 4;
  const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

  if (name.length < 2) {
    errors.push('Product name must be at least 2 characters.');
  }
  if (!category) {
    errors.push('Product category is required.');
  }
  if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
    errors.push('Selling price must be a valid non-negative number.');
  }

  const rawRecipe = Array.isArray(body.materialRecipe) ? body.materialRecipe : [];
  const materialRecipe = [];
  for (let i = 0; i < rawRecipe.length; i += 1) {
    const entry = rawRecipe[i];
    if (!entry || !isValidObjectId(entry.material)) {
      errors.push(`Recipe item ${i + 1}: valid raw material ID is required.`);
    }
    const qty = Number(entry?.quantityPerUnit);
    if (!Number.isFinite(qty) || qty <= 0) {
      errors.push(`Recipe item ${i + 1}: quantity per unit must be greater than 0.`);
    } else if (entry?.material) {
      materialRecipe.push({
        material: entry.material,
        quantityPerUnit: qty,
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      name,
      sku,
      category,
      description,
      sellingPrice,
      unit,
      image,
      gallery,
      estimatedProductionHours: Number.isFinite(estimatedProductionHours)
        ? estimatedProductionHours
        : 4,
      isActive,
      materialRecipe,
    },
  };
}

export function validateOrderInput(body = {}, { isUpdate = false } = {}) {
  const errors = [];
  const customer = typeof body.customer === 'string' ? body.customer.trim() : '';
  const items = Array.isArray(body.items) ? body.items : [];
  const orderDate = body.orderDate ? new Date(body.orderDate) : new Date();
  const expectedDeliveryDate = body.expectedDeliveryDate ? new Date(body.expectedDeliveryDate) : null;
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  const paymentStatus =
    typeof body.paymentStatus === 'string' && body.paymentStatus.trim()
      ? body.paymentStatus.trim()
      : 'Unpaid';
  const status =
    typeof body.status === 'string' && body.status.trim() ? body.status.trim() : 'Pending';
  const priority =
    typeof body.priority === 'string' && body.priority.trim() ? body.priority.trim() : 'Normal';

  if (!isUpdate || body.customer !== undefined) {
    if (!isValidObjectId(customer)) {
      errors.push('A valid customer ID is required.');
    }
  }

  if (!isUpdate || body.items !== undefined) {
    if (items.length === 0) {
      errors.push('At least one product item is required.');
    } else {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (!item || !isValidObjectId(item.product)) {
          errors.push(`Item ${i + 1}: valid product ID is required.`);
        }
        const qty = Number(item?.quantity);
        if (!Number.isFinite(qty) || qty < 1) {
          errors.push(`Item ${i + 1}: quantity must be at least 1.`);
        }
      }
    }
  }

  if (Number.isNaN(orderDate.getTime())) {
    errors.push('Order date is invalid.');
  }

  if (!isUpdate || body.expectedDeliveryDate !== undefined) {
    if (!expectedDeliveryDate || Number.isNaN(expectedDeliveryDate.getTime())) {
      errors.push('A valid expected delivery date is required.');
    }
  }

  if (body.paymentStatus !== undefined && !PAYMENT_STATUSES.includes(paymentStatus)) {
    errors.push(`Payment status must be one of: ${PAYMENT_STATUSES.join(', ')}.`);
  }

  if (body.status !== undefined && !ORDER_STATUSES.includes(status)) {
    errors.push(`Order status must be one of: ${ORDER_STATUSES.join(', ')}.`);
  }
  if (body.priority !== undefined && !ORDER_PRIORITIES.includes(priority)) {
    errors.push(`Priority must be one of: ${ORDER_PRIORITIES.join(', ')}.`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      customer,
      items,
      orderDate,
      expectedDeliveryDate,
      notes,
      paymentStatus,
      status,
      priority,
    },
  };
}
