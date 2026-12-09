import { isValidPhone } from '../utils/apiHelpers.js';

const PUBLIC_REGISTRATION_ROLES = ['Artisan'];

export function validateRegisterInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const requestedRole = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : 'Artisan';

  if (name.length < 2 || name.length > 80) {
    errors.push('Name must be between 2 and 80 characters long.');
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('A valid email address is required.');
  }
  if (password.length < 6) {
    errors.push('Password must be at least 6 characters long.');
  }
  if (phone && phone.length > 20) {
    errors.push('Phone number cannot exceed 20 characters.');
  }
  if (!PUBLIC_REGISTRATION_ROLES.includes(requestedRole)) {
    errors.push('Public registration only allows Artisan accounts. Manager accounts must be created by an Admin.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    // Never trust client-supplied role during public registration
    data: { name, email, password, phone, role: 'Artisan' },
  };
}

export function validateCreateManagerInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

  if (name.length < 2 || name.length > 80) {
    errors.push('Manager name must be between 2 and 80 characters long.');
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('A valid email address is required.');
  }
  if (password.length < 6) {
    errors.push('Password must be at least 6 characters long.');
  }
  if (phone && phone.length > 20) {
    errors.push('Phone number cannot exceed 20 characters.');
  }
  if (body.role && String(body.role).trim() !== 'Manager') {
    errors.push('This endpoint can only create Manager accounts.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { name, email, password, phone, role: 'Manager' },
  };
}

export function validateProfileUpdateInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : undefined;
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined;
  const phone = typeof body.phone === 'string' ? body.phone.trim() : undefined;
  const address = typeof body.address === 'string' ? body.address.trim() : undefined;
  const profilePicture =
    typeof body.profilePicture === 'string' ? body.profilePicture.trim() : undefined;

  if (body.role !== undefined || body.isActive !== undefined || body.approvalStatus !== undefined) {
    errors.push('Role, activation status, and approval status cannot be modified through profile update.');
  }

  if (name !== undefined && (name.length < 2 || name.length > 80)) {
    errors.push('Name must be between 2 and 80 characters long.');
  }
  if (email !== undefined && !/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('A valid email address is required.');
  }
  if (phone !== undefined && phone !== '' && !isValidPhone(phone)) {
    errors.push('A valid mobile number (at least 7 digits) is required.');
  }
  if (address !== undefined && address.length > 300) {
    errors.push('Address cannot exceed 300 characters.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(address !== undefined ? { address } : {}),
      ...(profilePicture !== undefined ? { profilePicture } : {}),
    },
  };
}

export function validateLoginInput(body = {}) {
  const errors = [];
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('A valid email address is required.');
  }
  if (!password) {
    errors.push('Password is required.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { email, password },
  };
}
