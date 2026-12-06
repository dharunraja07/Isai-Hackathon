const PUBLIC_REGISTRATION_ROLES = ['Manager', 'Artisan'];

export function validateRegisterInput(body = {}) {
  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : 'Artisan';

  if (name.length < 2) {
    errors.push('Name must be at least 2 characters long.');
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    errors.push('A valid email address is required.');
  }
  if (password.length < 6) {
    errors.push('Password must be at least 6 characters long.');
  }
  if (!PUBLIC_REGISTRATION_ROLES.includes(role)) {
    errors.push('Role must be either Manager or Artisan during registration.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { name, email, password, phone, role },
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
