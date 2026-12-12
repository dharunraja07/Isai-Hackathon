import { AlertCircle, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Button from '../../components/common/Button';
import LanguageSwitcher from '../../components/common/LanguageSwitcher';
import TranslationTree from '../../components/common/TranslationTree';
import Modal from '../../components/common/Modal';
import { useAuth } from '../../hooks/useAuth';
import { KOTTRAVAI_HERO, KOTTRAVAI_LOGO } from '../../utils/productImages';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@artisanerp.com', password: 'Password@123' },
  { label: 'Manager', email: 'manager@artisanerp.com', password: 'Password@123' },
  { label: 'Artisan', email: 'artisan@artisanerp.com', password: 'Password@123' },
];

export default function Login() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const redirectPath = location.state?.from?.pathname || '/dashboard';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password, rememberMe });
      navigate(redirectPath, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to sign in. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  async function quickLogin(account) {
    setEmail(account.email);
    setPassword(account.password);
    setError('');
    setSubmitting(true);
    try {
      await login({ email: account.email, password: account.password });
      navigate(redirectPath, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to sign in. Check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TranslationTree>
      <div className="min-h-screen bg-[#F5F0E6] flex flex-col lg:flex-row">
        {/* Left Heritage Showcase */}
        <div className="relative lg:w-1/2 min-h-[260px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-14 overflow-hidden bg-[#292524] text-[#FFFCF5]">
          <img
            src={KOTTRAVAI_HERO}
            alt="Kottravai traditional craftsmanship"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#292524] via-[#292524]/70 to-[#8B4513]/45" />

          <div className="relative z-10 flex items-center gap-3">
            <img
              src={KOTTRAVAI_LOGO}
              alt="Kottravai"
              className="w-11 h-11 rounded-xl object-contain bg-[#FFFCF5] p-1.5 border border-[#D4A373]/40"
            />
            <div>
              <p className="text-lg font-bold tracking-tight text-[#FFFCF5]">Kottravai</p>
              <p className="text-xs text-[#D4A373] font-medium">Revival of Heritage • ArtisanERP</p>
            </div>
          </div>

          <div className="relative z-10 max-w-lg mt-8 lg:mt-0 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4A373]/20 border border-[#D4A373]/40 text-[#D4A373] text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              Heritage Craft Enterprise Platform
            </span>
            <h1 className="text-2xl sm:text-4xl font-bold leading-tight text-[#FFFCF5]">
              Crafted by Village Artisans, Managed with Intelligence.
            </h1>
            <p className="text-sm text-[#F0E9DC]/90 leading-relaxed">
              Centralize coconut shell, banana fiber, terracotta, and gift hamper operations—from
              raw material procurement and production tracking to quality checks and artisan payouts.
            </p>
          </div>

          <div className="relative z-10 hidden lg:flex items-center gap-6 text-xs text-[#F0E9DC]/80 pt-6 border-t border-[#FFFCF5]/15">
            <span>Mathalampaarai &amp; Tenkasi Cluster</span>
            <span>•</span>
            <span>100% Natural Sustainable Crafts</span>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex-1 flex items-center justify-center p-4 sm:p-8 lg:p-12">
          <div className="w-full max-w-md bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="flex justify-end mb-4">
              <LanguageSwitcher />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-[#292524]">Welcome back</h2>
              <p className="mt-1 text-sm text-[#78716C]">
                Sign in to manage Kottravai&apos;s artisan operations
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
                <label htmlFor="login-email" className="block text-sm font-medium text-[#292524]">
                  Email Address
                </label>
                <div className="mt-1.5 relative">
                  <Mail className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@artisanerp.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] placeholder:text-[#78716C]/60 focus:outline-none focus:ring-2 focus:ring-[#D4A373] focus:border-[#8B4513]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-sm font-medium text-[#292524]">
                  Password
                </label>
                <div className="mt-1.5 relative">
                  <Lock className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] placeholder:text-[#78716C]/60 focus:outline-none focus:ring-2 focus:ring-[#D4A373] focus:border-[#8B4513]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78716C] hover:text-[#292524] cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-[#292524] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#E3D8C8] text-[#8B4513] focus:ring-[#D4A373]"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="font-medium text-[#8B4513] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              <Button type="submit" loading={submitting} className="w-full">
                Sign in to ArtisanERP
              </Button>
            </form>

            {import.meta.env.DEV && (
              <div className="mt-6 pt-5 border-t border-[#E3D8C8]">
                <p className="text-xs font-medium text-[#78716C] text-center mb-2.5">
                  One-Tap Demo Login
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.label}
                      type="button"
                      disabled={submitting}
                      onClick={() => quickLogin(acc)}
                      className="px-2.5 py-2 rounded-xl border border-[#E3D8C8] bg-[#F0E9DC]/60 text-xs font-medium text-[#292524] hover:bg-[#F0E9DC] disabled:opacity-50 transition cursor-pointer"
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="mt-6 text-center text-sm text-[#78716C]">
              New cluster member?{' '}
              <Link to="/register" className="font-semibold text-[#8B4513] hover:underline">
                Create an account
              </Link>
            </p>
            <p className="mt-3 pt-4 border-[#E3D8C8] text-center text-sm text-[#78716C]">
              Login Credentials are in the <span className="font-semibold text-[#8B4513]">GitHub ReadMe section</span>
            </p>

            <footer className="mt-8 pt-4 border-t border-[#E3D8C8] text-center text-xs text-[#78716C]">
              Developed by <span className="font-semibold text-[#8B4513]">Team Tech Wizards</span>
            </footer>
          </div>
        </div>

        <Modal
          isOpen={forgotOpen}
          onClose={() => setForgotOpen(false)}
          title="Password Assistance"
          size="sm"
        >
          <div className="space-y-3 text-sm text-[#78716C]">
            <p>
              For cluster security, password resets are handled by your Kottravai Cluster
              Administrator.
            </p>
            {import.meta.env.DEV && (
              <div className="p-3 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] text-xs text-[#292524]">
                <p className="font-semibold">Demo Credentials Available:</p>
                <p className="mt-1">Admin: admin@artisanerp.com / Password@123</p>
                <p>Manager: manager@artisanerp.com / Password@123</p>
                <p>Artisan: artisan@artisanerp.com / Password@123</p>
              </div>
            )}
            <div className="flex justify-end pt-2">
              <Button onClick={() => setForgotOpen(false)}>Got it</Button>
            </div>
          </div>
        </Modal>
      </div>
    </TranslationTree>
  );
}
