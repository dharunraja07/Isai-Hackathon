import { AlertCircle, Lock, Mail, Phone, User } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import Button from '../../components/common/Button';
import { useAuth } from '../../hooks/useAuth';
import { KOTTRAVAI_LOGO } from '../../utils/productImages';

export default function Register() {
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'Artisan',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (formData.name.trim().length < 2) {
      setError('Name must be at least 2 characters long.');
      return;
    }
    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        role: formData.role,
        password: formData.password,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm p-6 sm:p-8">
        <div className="text-center">
          <img
            src={KOTTRAVAI_LOGO}
            alt="Kottravai"
            className="mx-auto w-12 h-12 rounded-xl object-contain bg-white p-1.5 border border-[#E3D8C8]"
          />
          <h1 className="mt-4 text-2xl font-bold text-[#292524]">Join Kottravai ArtisanERP</h1>
          <p className="mt-1 text-sm text-[#78716C]">
            Create your cluster member account
          </p>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-[#292524]">
              Full Name
            </label>
            <div className="mt-1.5 relative">
              <User className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="reg-name"
                name="name"
                type="text"
                required
                value={formData.name}
                onChange={handleChange}
                placeholder="Regina S"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-[#292524]">
              Email Address
            </label>
            <div className="mt-1.5 relative">
              <Mail className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                value={formData.email}
                onChange={handleChange}
                placeholder="regina@kottravai.in"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium text-[#292524]">
                Phone
              </label>
              <div className="mt-1.5 relative">
                <Phone className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="9876543210"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-role" className="block text-sm font-medium text-[#292524]">
                Role
              </label>
              <select
                id="reg-role"
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="mt-1.5 w-full px-3 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
              >
                <option value="Artisan">Artisan</option>
                <option value="Manager">Manager</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-[#292524]">
              Password
            </label>
            <div className="mt-1.5 relative">
              <Lock className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="reg-password"
                name="password"
                type="password"
                required
                value={formData.password}
                onChange={handleChange}
                placeholder="At least 6 characters"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-sm font-medium text-[#292524]">
              Confirm Password
            </label>
            <div className="mt-1.5 relative">
              <Lock className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="reg-confirm"
                name="confirmPassword"
                type="password"
                required
                value={formData.confirmPassword}
                onChange={handleChange}
                placeholder="Re-enter your password"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
              />
            </div>
          </div>

          <Button type="submit" loading={submitting} className="w-full">
            Create account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-[#78716C]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#8B4513] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
