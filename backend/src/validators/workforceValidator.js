import { ARTISAN_PAYMENT_TYPES } from '../models/Artisan.js';
import { ATTENDANCE_STATUSES } from '../models/Attendance.js';
import { REJECTION_POLICIES } from '../models/Payment.js';
import { INSPECTION_TYPES } from '../models/QualityCheck.js';
import { isValidObjectId, isValidPhone } from '../utils/apiHelpers.js';

export function validateQualityInput(body = {}) {
  const errors = [];
  const production = typeof body.production === 'string' ? body.production.trim() : '';
  const inspectionType =
    typeof body.inspectionType === 'string' && body.inspectionType.trim()
      ? body.inspectionType.trim()
      : 'Initial';
  const parentQualityCheck =
    typeof body.parentQualityCheck === 'string' && body.parentQualityCheck.trim()
      ? body.parentQualityCheck.trim()
      : null;
  const inspectedQuantity = Number(body.inspectedQuantity);
  const acceptedQuantity = Number(body.acceptedQuantity);
  const rejectedQuantity = Number(body.rejectedQuantity);
  const reworkQuantity =
    body.reworkQuantity !== undefined && body.reworkQuantity !== ''
      ? Number(body.reworkQuantity)
      : rejectedQuantity;
  const defects = Array.isArray(body.defects)
    ? body.defects.map((d) => String(d).trim()).filter(Boolean)
    : [];
  const images = Array.isArray(body.images)
    ? body.images.map((img) => String(img).trim()).filter(Boolean)
    : [];
  const remarks = typeof body.remarks === 'string' ? body.remarks.trim() : '';
  const inspectionDate = body.inspectionDate ? new Date(body.inspectionDate) : new Date();

  if (!isValidObjectId(production)) {
    errors.push('A valid production plan ID is required.');
  }
  if (!INSPECTION_TYPES.includes(inspectionType)) {
    errors.push(`Inspection type must be one of: ${INSPECTION_TYPES.join(', ')}.`);
  }
  if (inspectionType === 'Rework' && !isValidObjectId(parentQualityCheck)) {
    errors.push('A valid parent quality check ID is required for rework inspection.');
  }
  if (!Number.isFinite(inspectedQuantity) || inspectedQuantity < 1) {
    errors.push('Inspected quantity must be at least 1.');
  }
  if (!Number.isFinite(acceptedQuantity) || acceptedQuantity < 0) {
    errors.push('Accepted quantity cannot be negative.');
  }
  if (!Number.isFinite(rejectedQuantity) || rejectedQuantity < 0) {
    errors.push('Rejected quantity cannot be negative.');
  }
  if (
    Number.isFinite(inspectedQuantity) &&
    Number.isFinite(acceptedQuantity) &&
    Number.isFinite(rejectedQuantity) &&
    Math.floor(acceptedQuantity) + Math.floor(rejectedQuantity) !== Math.floor(inspectedQuantity)
  ) {
    errors.push('Accepted quantity plus rejected quantity must equal inspected quantity.');
  }
  if (!Number.isFinite(reworkQuantity) || reworkQuantity < 0 || reworkQuantity > rejectedQuantity) {
    errors.push('Rework quantity must be between 0 and rejected quantity.');
  }
  if (remarks.length > 500) {
    errors.push('Remarks cannot exceed 500 characters.');
  }
  if (Number.isNaN(inspectionDate.getTime())) {
    errors.push('Inspection date is invalid.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      production,
      inspectionType,
      parentQualityCheck,
      inspectedQuantity: Math.floor(inspectedQuantity),
      acceptedQuantity: Math.floor(acceptedQuantity),
      rejectedQuantity: Math.floor(rejectedQuantity),
      reworkQuantity: Math.floor(reworkQuantity),
      defects,
      images,
      remarks,
      inspectionDate,
    },
  };
}

export function validateArtisanInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const artisanCode = typeof body.artisanCode === 'string' ? body.artisanCode.trim() : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const location = typeof body.location === 'string' ? body.location.trim() : '';
  const photo = typeof body.photo === 'string' ? body.photo.trim() : '';
  const paymentType =
    typeof body.paymentType === 'string' && body.paymentType.trim()
      ? body.paymentType.trim()
      : 'Piece-rate';
  const dailyWage = body.dailyWage !== undefined && body.dailyWage !== '' ? Number(body.dailyWage) : 0;
  const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;
  const joiningDate = body.joiningDate ? new Date(body.joiningDate) : new Date();
  const skills = Array.isArray(body.skills)
    ? body.skills.map((s) => String(s).trim()).filter(Boolean)
    : typeof body.skills === 'string'
      ? body.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
  const user = typeof body.user === 'string' && body.user.trim() ? body.user.trim() : null;

  if (name.length < 2 || name.length > 100) {
    errors.push('Artisan name must be between 2 and 100 characters.');
  }
  if (!isValidPhone(phone)) {
    errors.push('A valid phone number (at least 7 digits) is required.');
  }
  if (address.length > 300) {
    errors.push('Address cannot exceed 300 characters.');
  }
  if (!ARTISAN_PAYMENT_TYPES.includes(paymentType)) {
    errors.push(`Payment type must be one of: ${ARTISAN_PAYMENT_TYPES.join(', ')}.`);
  }
  if (!Number.isFinite(dailyWage) || dailyWage < 0) {
    errors.push('Daily wage cannot be negative.');
  }
  if (Number.isNaN(joiningDate.getTime())) {
    errors.push('Joining date is invalid.');
  }
  if (user && !isValidObjectId(user)) {
    errors.push('Linked user ID is invalid.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      name,
      artisanCode,
      phone,
      skills,
      address,
      location,
      photo,
      joiningDate,
      paymentType,
      dailyWage,
      isActive,
      user,
    },
  };
}

export function normalizeUtcDate(dateInput) {
  const raw = new Date(dateInput);
  if (Number.isNaN(raw.getTime())) return null;
  const isoDay = new Date(dateInput).toISOString().slice(0, 10);
  return new Date(`${isoDay}T00:00:00.000Z`);
}

export function validateAttendanceRecord(record = {}) {
  const errors = [];
  const artisan = typeof record.artisan === 'string' ? record.artisan.trim() : '';
  const normalizedDate = record.date ? normalizeUtcDate(record.date) : null;
  const status = typeof record.status === 'string' ? record.status.trim() : '';
  const checkIn = typeof record.checkIn === 'string' ? record.checkIn.trim() : '';
  const checkOut = typeof record.checkOut === 'string' ? record.checkOut.trim() : '';

  if (!isValidObjectId(artisan)) {
    errors.push('A valid artisan ID is required.');
  }
  if (!normalizedDate) {
    errors.push('A valid attendance date is required.');
  }
  if (!ATTENDANCE_STATUSES.includes(status)) {
    errors.push(`Status must be one of: ${ATTENDANCE_STATUSES.join(', ')}.`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { artisan, date: normalizedDate, status, checkIn, checkOut },
  };
}

export function validatePaymentInput(body = {}) {
  const errors = [];
  const artisan = typeof body.artisan === 'string' ? body.artisan.trim() : '';
  const workAssignment =
    typeof body.workAssignment === 'string' && body.workAssignment.trim()
      ? body.workAssignment.trim()
      : null;
  const periodStart = body.periodStart ? normalizeUtcDate(body.periodStart) : null;
  const periodEnd = body.periodEnd ? normalizeUtcDate(body.periodEnd) : null;
  const rejectionPolicy =
    typeof body.rejectionPolicy === 'string' && body.rejectionPolicy.trim()
      ? body.rejectionPolicy.trim()
      : 'exclude_rejected';
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  const dailyWageRate =
    body.dailyWageRate !== undefined && body.dailyWageRate !== ''
      ? Number(body.dailyWageRate)
      : undefined;

  if (!isValidObjectId(artisan)) {
    errors.push('A valid artisan ID is required.');
  }
  if (workAssignment && !isValidObjectId(workAssignment)) {
    errors.push('Work assignment ID is invalid.');
  }
  if (!periodStart || !periodEnd) {
    errors.push('Valid periodStart and periodEnd dates are required.');
  } else if (periodEnd < periodStart) {
    errors.push('periodEnd cannot be earlier than periodStart.');
  }
  if (!REJECTION_POLICIES.includes(rejectionPolicy)) {
    errors.push(`Rejection policy must be one of: ${REJECTION_POLICIES.join(', ')}.`);
  }
  if (dailyWageRate !== undefined && (!Number.isFinite(dailyWageRate) || dailyWageRate < 0)) {
    errors.push('Daily wage rate cannot be negative.');
  }
  if (notes.length > 400) {
    errors.push('Notes cannot exceed 400 characters.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      artisan,
      workAssignment,
      periodStart,
      periodEnd,
      rejectionPolicy,
      notes,
      dailyWageRate,
    },
  };
}
