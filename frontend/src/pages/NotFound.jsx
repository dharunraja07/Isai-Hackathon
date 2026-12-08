import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import TranslationTree from '../components/common/TranslationTree';

export default function NotFound() {
  const { isAuthenticated } = useAuth();

  return (
    <TranslationTree>
    <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-8 text-center shadow-sm">
        <div className="mx-auto w-12 h-12 rounded-full bg-[#F0E9DC] flex items-center justify-center text-[#8B4513]">
          <Compass className="w-6 h-6" />
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#8B4513]">
          Error 404
        </p>
        <h1 className="mt-1 text-xl font-bold text-[#292524]">Page Not Found</h1>
        <p className="mt-2 text-sm text-[#78716C]">
          The page you requested does not exist or may have been moved.
        </p>
        <Link
          to={isAuthenticated ? '/dashboard' : '/login'}
          className="mt-6 inline-flex items-center justify-center px-4 py-2 rounded-xl text-sm font-medium bg-[#8B4513] text-[#FFFCF5] hover:bg-[#72380F] transition"
        >
          {isAuthenticated ? 'Back to Dashboard' : 'Go to Login'}
        </Link>
      </div>
    </div>
    </TranslationTree>
  );
}
