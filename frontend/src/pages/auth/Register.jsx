import { AlertCircle, CheckCircle2, Lock, Mail, Phone, User } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Button from '../../components/common/Button';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import TranslationTree from '../../components/common/TranslationTree';
import { useAuth } from '../../hooks/useAuth';
import { KOTTRAVAI_LOGO } from '../../utils/productImages';

export default function Register() {
  const { register, isAuthenticated } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedMessage, setSubmittedMessage] = useState('');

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
      const result = await register({
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        password: formData.password,
      });
      setSubmittedMessage(
        result.message ||
          'Artisan registration submitted. An administrator must approve your account before you can sign in.'
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TranslationTree>
    <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm p-6 sm:p-8">
        <div className="flex justify-end mb-4">
          <LanguageSwitcher />
        </div>
        <div className="text-center">
          <img
            src={KOTTRAVAI_LOGO}
            alt="Kottravai"
            className="mx-auto w-12 h-12 rounded-xl object-contain bg-white p-1.5 border border-[#E3D8C8]"
          />
          <h1 className="mt-4 text-2xl font-bold text-[#292524]">Artisan Registration</h1>
          <p className="mt-1 text-sm text-[#78716C]">
            Join Kottravai ArtisanERP as a registered artisan
          </p>
          <span className="mt-2 inline-block px-3 py-1 rounded-full text-xs font-medium bg-[#F0E9DC] text-[#8B4513] border border-[#E3D8C8]">
            Public registration is for Artisan accounts (Admin approval required)
          </span>
        </div>

        {submittedMessage ? (
          <div className="mt-6 space-y-4">
            <div className="p-4 rounded-2xl bg-[#52796F]/10 border border-[#52796F]/30 text-sm text-[#52796F] flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Registration Pending Approval</p>
                <p className="mt-1 text-xs leading-relaxed text-[#292524]">{submittedMessage}</p>
              </div>
            </div>
            <Link
              to="/login"
              className="block w-full text-center py-2.5 px-4 rounded-xl text-sm font-semibold bg-[#8B4513] text-white hover:bg-[#73380E] transition"
            >
              Return to Sign In
            </Link>
          </div>
        ) : (
          <>
            {error && (
              <div className="mt-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-sm text-[#DC2626]">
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
                    required
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="9876543210"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#D4A373]"
                  />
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
                Submit Artisan Registration
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-[#78716C]">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-[#8B4513] hover:underline">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
    </TranslationTree>
  );
}
