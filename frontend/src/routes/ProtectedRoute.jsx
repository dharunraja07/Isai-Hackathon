import { ShieldAlert } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import Loader from '../components/common/Loader';
import TranslationTree from '../components/common/TranslationTree';
import { useAuth } from '../hooks/useAuth';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loader fullScreen label="Verifying session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <TranslationTree>
      <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-8 text-center shadow-sm">
          <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-[#DC2626]">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="mt-4 text-xl font-semibold text-[#292524]">Access Denied</h2>
          <p className="mt-2 text-sm text-[#78716C]">
            Your role (<span className="font-medium text-[#292524]">{user.role}</span>) does not
            have permission to view this page.
          </p>
          <Link
            to="/dashboard"
            className="mt-6 inline-flex items-center justify-center px-4 py-2 rounded-xl text-sm font-medium bg-[#8B4513] text-[#FFFCF5] hover:bg-[#72380F] transition"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
      </TranslationTree>
    );
  }

  return children;
}
