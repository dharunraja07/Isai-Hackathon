import { AlertCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import Loader from '../../components/common/Loader';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';

const ROLE_STYLES = {
  Admin: 'bg-blue-50 text-[#2563EB]',
  Manager: 'bg-amber-50 text-[#F59E0B]',
  Artisan: 'bg-emerald-50 text-[#22C55E]',
};

export default function Users() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadUsers() {
      setLoading(true);
      setError('');
      try {
        const response = await api.get('/auth/users');
        setUsers(response.data?.data?.users || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load users.');
      } finally {
        setLoading(false);
      }
    }

    loadUsers();
  }, []);

  return (
    <MainLayout title="Users & Access">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#2563EB]" />
            <div>
              <h2 className="text-base font-semibold text-[#111827]">Registered Cluster Users</h2>
              <p className="text-xs text-[#6B7280]">Admin-only role directory from MongoDB</p>
            </div>
          </div>
          <span className="text-xs font-medium text-[#6B7280]">Total: {users.length}</span>
        </div>

        {loading ? (
          <Loader label="Loading users..." />
        ) : error ? (
          <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100">
              {users.map((u) => (
                <div key={u.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#111827] text-sm truncate">{u.name}</p>
                    <p className="text-xs text-[#6B7280] truncate">{u.email}</p>
                    {u.phone && <p className="text-xs text-[#6B7280]">{u.phone}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        ROLE_STYLES[u.role] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {u.role}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        u.isActive ? 'text-[#22C55E]' : 'text-[#EF4444]'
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
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                    <th className="px-6 py-3">Name</th>
                    <th className="px-6 py-3">Email</th>
                    <th className="px-6 py-3">Phone</th>
                    <th className="px-6 py-3">Role</th>
                    <th className="px-6 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-3.5 font-medium text-[#111827]">{u.name}</td>
                      <td className="px-6 py-3.5 text-[#6B7280]">{u.email}</td>
                      <td className="px-6 py-3.5 text-[#6B7280]">{u.phone || '—'}</td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            ROLE_STYLES[u.role] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-6 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            u.isActive ? 'text-[#22C55E]' : 'text-[#EF4444]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.isActive ? 'bg-[#22C55E]' : 'bg-[#EF4444]'
                            }`}
                          />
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
