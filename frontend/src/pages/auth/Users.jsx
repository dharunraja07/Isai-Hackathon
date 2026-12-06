import { AlertCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import Loader from '../../components/common/Loader';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';

const ROLE_STYLES = {
  Admin: 'bg-[#8B4513]/15 text-[#8B4513]',
  Manager: 'bg-[#D97706]/15 text-[#D97706]',
  Artisan: 'bg-[#52796F]/15 text-[#52796F]',
};

export default function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get('/auth/users')
      .then((response) => {
        if (!ignore) {
          setUsers(response.data?.data?.users || []);
          setError('');
        }
      })
      .catch((err) => {
        if (!ignore) setError(err.response?.data?.message || 'Failed to load users.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  return (
    <MainLayout title="Users & Access">
      <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E3D8C8] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#8B4513]" />
            <div>
              <h2 className="text-base font-bold text-[#292524]">Registered Cluster Users</h2>
              <p className="text-xs text-[#78716C]">Admin-only role directory from MongoDB</p>
            </div>
          </div>
          <span className="text-xs font-medium text-[#78716C]">Total: {users.length}</span>
        </div>

        {loading ? (
          <Loader label="Loading users..." />
        ) : error ? (
          <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[#E3D8C8]">
              {users.map((u) => (
                <div key={u.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#292524] text-sm truncate">{u.name}</p>
                    <p className="text-xs text-[#78716C] truncate">{u.email}</p>
                    {u.phone && <p className="text-xs text-[#78716C]">{u.phone}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        ROLE_STYLES[u.role] || 'bg-[#F0E9DC] text-[#78716C]'
                      }`}
                    >
                      {u.role}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        u.isActive ? 'text-[#52796F]' : 'text-[#DC2626]'
                      }`}
                    >
                      {u.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3D8C8] bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                    <th className="px-6 py-3">Name</th>
                    <th className="px-6 py-3">Email</th>
                    <th className="px-6 py-3">Phone</th>
                    <th className="px-6 py-3">Role</th>
                    <th className="px-6 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3D8C8] text-sm">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F0E9DC]/40">
                      <td className="px-6 py-3.5 font-medium text-[#292524]">{u.name}</td>
                      <td className="px-6 py-3.5 text-[#78716C]">{u.email}</td>
                      <td className="px-6 py-3.5 text-[#78716C]">{u.phone || '—'}</td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            ROLE_STYLES[u.role] || 'bg-[#F0E9DC] text-[#78716C]'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`text-xs font-semibold ${
                            u.isActive ? 'text-[#52796F]' : 'text-[#DC2626]'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
}
