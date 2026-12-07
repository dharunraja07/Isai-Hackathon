import { PRODUCTION_STATUSES } from '../models/Production.js';
import { isSameOrAfterUtcDay, isValidObjectId } from '../utils/apiHelpers.js';

export function validateProductionInput(body = {}) {
  const errors = [];
  const order = typeof body.order === 'string' ? body.order.trim() : '';
  const product = typeof body.product === 'string' ? body.product.trim() : '';
  const plannedQuantity = Number(body.plannedQuantity);
  const startDate = body.startDate ? new Date(body.startDate) : new Date();
  const expectedEndDate = body.expectedEndDate ? new Date(body.expectedEndDate) : null;

  if (!isValidObjectId(order)) {
    errors.push('A valid order ID is required.');
  }
  if (!isValidObjectId(product)) {
    errors.push('A valid product ID is required.');
  }
  if (!Number.isFinite(plannedQuantity) || plannedQuantity < 1) {
    errors.push('Planned quantity must be at least 1.');
  }
  if (Number.isNaN(startDate.getTime())) {
    errors.push('Start date is invalid.');
  }
  if (!expectedEndDate || Number.isNaN(expectedEndDate.getTime())) {
    errors.push('A valid expected end date is required.');
  } else if (!Number.isNaN(startDate.getTime()) && !isSameOrAfterUtcDay(expectedEndDate, startDate)) {
    errors.push('Expected end date cannot be earlier than start date.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      order,
      product,
      plannedQuantity: Math.floor(plannedQuantity),
      startDate,
      expectedEndDate,
    },
  };
}

export function validateProductionStatusInput(body = {}) {
  const errors = [];
  const status = typeof body.status === 'string' ? body.status.trim() : '';
  const note = typeof body.note === 'string' ? body.note.trim() : '';

  if (!PRODUCTION_STATUSES.includes(status)) {
    errors.push(`Status must be one of: ${PRODUCTION_STATUSES.join(', ')}.`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { status, note },
  };
}

export function validateAssignmentInput(body = {}) {
  const errors = [];
  const production = typeof body.production === 'string' ? body.production.trim() : '';
  const artisan = typeof body.artisan === 'string' ? body.artisan.trim() : '';
  const assignedQuantity = Number(body.assignedQuantity);
  const ratePerUnit = Number(body.ratePerUnit);
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';

  if (!isValidObjectId(production)) {
    errors.push('A valid production plan ID is required.');
  }
  if (!isValidObjectId(artisan)) {
    errors.push('A valid artisan ID is required.');
  }
  if (!Number.isFinite(assignedQuantity) || assignedQuantity < 1) {
    errors.push('Assigned quantity must be at least 1.');
  }
  if (!Number.isFinite(ratePerUnit) || ratePerUnit < 0) {
    errors.push('Rate per unit must be a non-negative number.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      production,
      artisan,
      assignedQuantity: Math.floor(assignedQuantity),
      ratePerUnit,
      notes,
    },
  };
}
