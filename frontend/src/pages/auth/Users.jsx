import { AlertCircle, CheckCircle2, Pencil, ShieldCheck, Trash2, UserPlus, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import EditProfileModal from '../../components/common/EditProfileModal';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';

const ROLE_STYLES = {
  Admin: 'bg-[#8B4513]/15 text-[#8B4513]',
  Manager: 'bg-[#D97706]/15 text-[#D97706]',
  Artisan: 'bg-[#52796F]/15 text-[#52796F]',
};

const APPROVAL_STYLES = {
  Approved: 'bg-[#52796F]/15 text-[#52796F]',
  Pending: 'bg-[#D97706]/15 text-[#D97706]',
  Rejected: 'bg-[#DC2626]/15 text-[#DC2626]',
};

const EMPTY_MANAGER = {
  name: '',
  email: '',
  phone: '',
  password: '',
};

export default function Users() {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'Admin';

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [reloadKey, setReloadKey] = useState(0);

  const [mgrOpen, setMgrOpen] = useState(false);
  const [mgrForm, setMgrForm] = useState(EMPTY_MANAGER);
  const [savingMgr, setSavingMgr] = useState(false);
  const [mgrError, setMgrError] = useState('');
  const [actionUserId, setActionUserId] = useState('');
  const [editingUser, setEditingUser] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
  }, [reloadKey]);

  const reloadUsers = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  async function handleCreateManager(e) {
    e.preventDefault();
    setMgrError('');
    setSavingMgr(true);
    try {
      await api.post('/auth/managers', mgrForm);
      setFeedback({ type: 'success', text: 'Manager account created successfully.' });
      setMgrOpen(false);
      setMgrForm(EMPTY_MANAGER);
      reloadUsers();
    } catch (err) {
      setMgrError(err.response?.data?.message || 'Failed to create manager.');
    } finally {
      setSavingMgr(false);
    }
  }

  async function handleApprove(userId) {
    setActionUserId(userId);
    try {
      const res = await api.patch(`/auth/users/${userId}/approve`);
      setFeedback({
        type: 'success',
        text: res.data?.message || 'Account approved and activated.',
      });
      reloadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to approve account.',
      });
    } finally {
      setActionUserId('');
    }
  }

  async function handleDeleteUser() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/auth/users/${deleteTarget.id}`);
      setFeedback({
        type: 'success',
        text: res.data?.message || `${deleteTarget.role} "${deleteTarget.name}" deleted.`,
      });
      setDeleteTarget(null);
      reloadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to delete user.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleReject(userId) {
    setActionUserId(userId);
    try {
      const res = await api.patch(`/auth/users/${userId}/reject`);
      setFeedback({
        type: 'success',
        text: res.data?.message || 'Account deactivated.',
      });
      reloadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to reject/deactivate account.',
      });
    } finally {
      setActionUserId('');
    }
  }

  async function handleDeleteUser() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/auth/users/${deleteTarget.id}`);
      setFeedback({
        type: 'success',
        text: res.data?.message || `${deleteTarget.role} "${deleteTarget.name}" deleted.`,
      });
      setDeleteTarget(null);
      reloadUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to delete user.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <MainLayout title="Users & Access">
      <div className="space-y-5">
        {feedback.text && (
          <div
            className={`px-4 py-3 rounded-2xl border text-sm flex items-center justify-between ${
              feedback.type === 'error'
                ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]'
                : 'bg-[#52796F]/10 border-[#52796F]/30 text-[#52796F]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback({ type: '', text: '' })}
              className="text-xs font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-[#E3D8C8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#8B4513] shrink-0" />
              <div>
                <h2 className="text-base font-bold text-[#292524]">Registered Cluster Users</h2>
                <p className="text-xs text-[#78716C]">
                  Approve artisan registrations or provision Manager accounts ({users.length} users)
                </p>
              </div>
            </div>
            {isAdmin && (
              <Button
                onClick={() => {
                  setMgrForm(EMPTY_MANAGER);
                  setMgrError('');
                  setMgrOpen(true);
                }}
                size="sm"
                className="w-full sm:w-auto"
              >
                <UserPlus className="w-4 h-4" />
                Create Manager
              </Button>
            )}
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
                  <div key={u.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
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
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            APPROVAL_STYLES[u.approvalStatus || 'Approved']
                          }`}
                        >
                          {u.approvalStatus || (u.isActive ? 'Approved' : 'Rejected')}
                        </span>
                      </div>
                    </div>

                    {(u.role !== 'Admin' || isAdmin) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isAdmin && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setEditingUser(u)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </Button>
                        )}
                        {u.role !== 'Admin' && (u.approvalStatus !== 'Approved' || !u.isActive) && (
                          <Button
                            size="sm"
                            loading={actionUserId === u.id}
                            onClick={() => handleApprove(u.id)}
                            className="flex-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </Button>
                        )}
                        {u.role !== 'Admin' && u.isActive && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={actionUserId === u.id}
                            onClick={() => handleReject(u.id)}
                            className="flex-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Deactivate
                          </Button>
                        )}
                        {isAdmin && u.role !== 'Admin' && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setDeleteTarget(u)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E3D8C8] bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                      <th className="px-6 py-3">Name</th>
                      <th className="px-6 py-3">Email & Phone</th>
                      <th className="px-6 py-3">Role</th>
                      <th className="px-6 py-3">Approval</th>
                      <th className="px-6 py-3">Active</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3D8C8] text-sm">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#F0E9DC]/40">
                        <td className="px-6 py-3.5 font-medium text-[#292524]">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-full overflow-hidden bg-[#8B4513]/15 text-[#8B4513] flex items-center justify-center text-xs font-bold shrink-0">
                              {u.profilePicture ? (
                                <img
                                  src={u.profilePicture}
                                  alt={u.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                u.name?.charAt(0)?.toUpperCase() || 'U'
                              )}
                            </span>
                            <span>{u.name}</span>
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-xs">
                          <p className="text-[#292524]">{u.email}</p>
                          <p className="text-[#78716C]">{u.phone || '—'}</p>
                        </td>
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
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              APPROVAL_STYLES[u.approvalStatus || 'Approved']
                            }`}
                          >
                            {u.approvalStatus || 'Approved'}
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
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isAdmin && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setEditingUser(u)}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </Button>
                            )}
                            {u.role !== 'Admin' && (u.approvalStatus !== 'Approved' || !u.isActive) && (
                              <Button
                                size="sm"
                                loading={actionUserId === u.id}
                                onClick={() => handleApprove(u.id)}
                              >
                                Approve
                              </Button>
                            )}
                            {u.role !== 'Admin' && u.isActive && (
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={actionUserId === u.id}
                                onClick={() => handleReject(u.id)}
                              >
                                Deactivate
                              </Button>
                            )}
                            {isAdmin && u.role !== 'Admin' && (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => setDeleteTarget(u)}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Manager Account Modal */}
      <Modal
        isOpen={mgrOpen}
        onClose={() => setMgrOpen(false)}
        title="Create Manager Account"
        size="sm"
      >
        <form onSubmit={handleCreateManager} className="space-y-4">
          {mgrError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {mgrError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={mgrForm.name}
              onChange={(e) => setMgrForm({ ...mgrForm, name: e.target.value })}
              placeholder="Cluster Manager Name"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Email</label>
            <input
              type="email"
              required
              value={mgrForm.email}
              onChange={(e) => setMgrForm({ ...mgrForm, email: e.target.value })}
              placeholder="manager@kottravai.in"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Phone</label>
            <input
              type="text"
              value={mgrForm.phone}
              onChange={(e) => setMgrForm({ ...mgrForm, phone: e.target.value })}
              placeholder="9876543210"
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">
              Initial Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={mgrForm.password}
              onChange={(e) => setMgrForm({ ...mgrForm, password: e.target.value })}
              placeholder="Minimum 6 characters"
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setMgrOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingMgr}>
              Create Manager
            </Button>
          </div>
        </form>
      </Modal>

      <EditProfileModal
        isOpen={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        targetUser={editingUser}
        onSaved={() => {
          reloadUsers();
        }}
      />

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.role || 'User'}`}
        size="sm"
      >
        <p className="text-sm text-[#78716C]">
          Are you sure you want to permanently delete{' '}
          <span className="font-semibold text-[#292524]">{deleteTarget?.name}</span> (
          {deleteTarget?.role})? This will remove their login account
          {deleteTarget?.role === 'Artisan' ? ' and linked Artisan profile' : ''} from the website.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={handleDeleteUser}>
            Delete Permanently
          </Button>
        </div>
      </Modal>
    </MainLayout>
  );
}
