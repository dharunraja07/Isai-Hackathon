import mongoose from 'mongoose';

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function isValidPhone(phone = '') {
  const digits = phone.replace(/\D/g, '');
  return /^[+\d\s\-().]{7,20}$/.test(phone) && digits.length >= 7;
}

export function isSameOrAfterUtcDay(laterDate, earlierDate) {
  const later = new Date(laterDate);
  const earlier = new Date(earlierDate);
  if (Number.isNaN(later.getTime()) || Number.isNaN(earlier.getTime())) return false;
  return later.toISOString().slice(0, 10) >= earlier.toISOString().slice(0, 10);
}

export function escapeRegex(value = '') {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function parsePagination(query = {}, defaultLimit = 10, maxLimit = 100) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;

  return { page, limit, skip };
}

export function buildPaginationMeta(total, page, limit) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
