import { isValidObjectId } from '../utils/apiHelpers.js';

export function validateMaterialInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const unit = typeof body.unit === 'string' ? body.unit.trim() : '';
  const availableStock =
    body.availableStock !== undefined ? Number(body.availableStock) : 0;
  const minimumStock = body.minimumStock !== undefined ? Number(body.minimumStock) : 0;
  const unitCost = Number(body.unitCost);

  if (name.length < 2) {
    errors.push('Material name must be at least 2 characters.');
  }
  if (!category) {
    errors.push('Material category is required.');
  }
  if (!unit) {
    errors.push('Unit of measurement is required.');
  }
  if (!Number.isFinite(availableStock) || availableStock < 0) {
    errors.push('Available stock cannot be negative.');
  }
  if (!Number.isFinite(minimumStock) || minimumStock < 0) {
    errors.push('Minimum stock cannot be negative.');
  }
  if (!Number.isFinite(unitCost) || unitCost < 0) {
    errors.push('Unit cost must be a valid non-negative number.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { name, category, unit, availableStock, minimumStock, unitCost },
  };
}

export function validateSupplierInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';

  if (name.length < 2) {
    errors.push('Supplier name must be at least 2 characters.');
  }
  if (!phone || phone.length < 7) {
    errors.push('A valid supplier phone number is required.');
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('Please provide a valid email address.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { name, phone, email, address },
  };
}

export function validatePurchaseOrderInput(body = {}) {
  const errors = [];
  const supplier = typeof body.supplier === 'string' ? body.supplier.trim() : '';
  const items = Array.isArray(body.items) ? body.items : [];
  const orderDate = body.orderDate ? new Date(body.orderDate) : new Date();
  const expectedDeliveryDate = body.expectedDeliveryDate
    ? new Date(body.expectedDeliveryDate)
    : null;
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  if (!isValidObjectId(supplier)) {
    errors.push('A valid supplier ID is required.');
  }

  if (items.length === 0) {
    errors.push('At least one raw material item is required.');
  } else {
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item || !isValidObjectId(item.material)) {
        errors.push(`Item ${i + 1}: valid raw material ID is required.`);
      }
      const qty = Number(item?.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        errors.push(`Item ${i + 1}: quantity must be greater than 0.`);
      }
      if (item?.unitCost !== undefined && item?.unitCost !== '') {
        const cost = Number(item.unitCost);
        if (!Number.isFinite(cost) || cost < 0) {
          errors.push(`Item ${i + 1}: unit cost cannot be negative.`);
        }
      }
    }
  }

  if (Number.isNaN(orderDate.getTime())) {
    errors.push('Order date is invalid.');
  }

  if (!expectedDeliveryDate || Number.isNaN(expectedDeliveryDate.getTime())) {
    errors.push('A valid expected delivery date is required.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { supplier, items, orderDate, expectedDeliveryDate, notes },
  };
}
