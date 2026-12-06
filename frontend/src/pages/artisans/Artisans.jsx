import { AlertCircle, Eye, Pencil, Plus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';

const EMPTY_ARTISAN = {
  name: '',
  phone: '',
  skills: '',
  address: '',
  joiningDate: toInputDate(new Date()),
  paymentType: 'Piece-rate',
  dailyWage: '0',
  isActive: true,
};

export default function Artisans() {
  const [artisans, setArtisans] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [paymentTypeFilter, setPaymentTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [editingArtisan, setEditingArtisan] = useState(null);
  const [formData, setFormData] = useState(EMPTY_ARTISAN);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [details, setDetails] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get('/artisans', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          paymentType: paymentTypeFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setArtisans(res.data?.data?.artisans || []);
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load artisans.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, search, paymentTypeFilter, reloadKey]);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  function openCreateModal() {
    setEditingArtisan(null);
    setFormData(EMPTY_ARTISAN);
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(artisan) {
    setEditingArtisan(artisan);
    setFormData({
      name: artisan.name || '',
      phone: artisan.phone || '',
      skills: (artisan.skills || []).join(', '),
      address: artisan.address || '',
      joiningDate: toInputDate(artisan.joiningDate),
      paymentType: artisan.paymentType || 'Piece-rate',
      dailyWage: String(artisan.dailyWage ?? 0),
      isActive: artisan.isActive ?? true,
    });
    setFormError('');
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...formData,
        dailyWage: Number(formData.dailyWage || 0),
      };
      if (editingArtisan) {
        await api.put(`/artisans/${editingArtisan._id}`, payload);
        setFeedback({ type: 'success', text: 'Artisan updated successfully.' });
      } else {
        await api.post('/artisans', payload);
        setFeedback({ type: 'success', text: 'Artisan registered successfully.' });
      }
      setFormOpen(false);
      triggerReload();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save artisan.');
    } finally {
      setSaving(false);
    }
  }

  async function openProfile(artisan) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetails(null);
    try {
      const res = await api.get(`/artisans/${artisan._id}`);
      setDetails(res.data?.data || null);
    } catch {
      // Keep empty state
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <MainLayout title="Artisans">
      <div className="space-y-5">
        {feedback.text && (
          <div
            className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between ${
              feedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-[#EF4444]'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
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

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <SearchBar
              value={search}
              onChange={(val) => {
                setLoading(true);
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search artisans by name, phone, or skill..."
              className="sm:w-80"
            />
            <select
              value={paymentTypeFilter}
              onChange={(e) => {
                setLoading(true);
                setPaymentTypeFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="">All Payment Types</option>
              <option value="Piece-rate">Piece-rate</option>
              <option value="Daily wage">Daily wage</option>
            </select>
          </div>

          <Button onClick={openCreateModal} className="w-full sm:w-auto">
            <Plus className="w-4 h-4" />
            Register Artisan
          </Button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading artisans..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : artisans.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#111827]">No artisans found</p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {artisans.map((art) => (
                  <div key={art._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#111827]">{art.name}</p>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          {art.phone} • {art.paymentType}
                          {art.paymentType === 'Daily wage'
                            ? ` (${formatCurrency(art.dailyWage)}/day)`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          art.isActive
                            ? 'bg-emerald-50 text-[#22C55E]'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {art.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    {(art.skills || []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {art.skills.map((skill) => (
                          <span
                            key={skill}
                            className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-[#111827]"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => openProfile(art)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Profile
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => openEditModal(art)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-6 py-3">Artisan</th>
                      <th className="px-6 py-3">Phone</th>
                      <th className="px-6 py-3">Skills</th>
                      <th className="px-6 py-3">Payment Model</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {artisans.map((art) => (
                      <tr key={art._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-[#111827]">{art.name}</p>
                          <p className="text-xs text-[#6B7280]">
                            Joined {formatDate(art.joiningDate)}
                          </p>
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280]">{art.phone}</td>
                        <td className="px-6 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {(art.skills || []).map((skill) => (
                              <span
                                key={skill}
                                className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-[#111827]"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-[#111827]">
                          {art.paymentType}
                          {art.paymentType === 'Daily wage' && (
                            <span className="text-xs text-[#6B7280] ml-1">
                              ({formatCurrency(art.dailyWage)}/day)
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-3.5">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              art.isActive
                                ? 'bg-emerald-50 text-[#22C55E]'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {art.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openProfile(art)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                              title="View performance & history"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(art)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#111827] cursor-pointer"
                              title="Edit artisan"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {pagination.totalPages > 1 && (
            <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#6B7280]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p - 1);
                  }}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingArtisan ? 'Edit Artisan' : 'Register Artisan'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Full Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">Phone *</label>
              <input
                type="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">
              Skills (comma-separated)
            </label>
            <input
              type="text"
              value={formData.skills}
              onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
              placeholder="Cotton Stitching, Handloom Weaving, Embroidery"
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Payment Type</label>
              <select
                value={formData.paymentType}
                onChange={(e) => setFormData({ ...formData, paymentType: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="Piece-rate">Piece-rate</option>
                <option value="Daily wage">Daily wage</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">Daily Wage (₹)</label>
              <input
                type="number"
                min="0"
                value={formData.dailyWage}
                onChange={(e) => setFormData({ ...formData, dailyWage: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">Joining Date</label>
              <input
                type="date"
                value={formData.joiningDate}
                onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Address</label>
            <textarea
              rows={2}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            Artisan is active
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingArtisan ? 'Save Changes' : 'Register Artisan'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={details?.artisan?.name || 'Artisan Profile'}
        size="lg"
      >
        {detailLoading ? (
          <Loader label="Loading artisan performance..." />
        ) : (
          details && (
            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm">
                <div>
                  <p className="text-xs text-[#6B7280]">Assigned Tasks</p>
                  <p className="text-lg font-bold text-[#111827]">
                    {details.performance?.assignmentCount || 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Total Assigned Units</p>
                  <p className="text-lg font-bold text-[#111827]">
                    {details.performance?.totalAssigned || 0}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Total Completed Units</p>
                  <p className="text-lg font-bold text-[#22C55E]">
                    {details.performance?.totalCompleted || 0}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  Work Assignments ({details.assignments?.length || 0})
                </h3>
                {!details.assignments?.length ? (
                  <p className="text-xs text-[#6B7280]">No work assigned yet.</p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2">Plan #</th>
                          <th className="px-4 py-2">Product</th>
                          <th className="px-4 py-2">Progress</th>
                          <th className="px-4 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {details.assignments.map((a) => (
                          <tr key={a._id}>
                            <td className="px-4 py-2 font-medium">{a.production?.planNumber}</td>
                            <td className="px-4 py-2">{a.production?.product?.name}</td>
                            <td className="px-4 py-2">
                              {a.completedQuantity} / {a.assignedQuantity}
                            </td>
                            <td className="px-4 py-2">{a.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  Payment History ({details.payments?.length || 0})
                </h3>
                {!details.payments?.length ? (
                  <p className="text-xs text-[#6B7280]">No payments recorded yet.</p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2">Payment #</th>
                          <th className="px-4 py-2">Amount</th>
                          <th className="px-4 py-2">Status</th>
                          <th className="px-4 py-2">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {details.payments.map((p) => (
                          <tr key={p._id}>
                            <td className="px-4 py-2 font-medium">{p.paymentNumber}</td>
                            <td className="px-4 py-2 font-semibold">{formatCurrency(p.amount)}</td>
                            <td className="px-4 py-2">{p.paymentStatus}</td>
                            <td className="px-4 py-2">{formatDate(p.paymentDate || p.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </MainLayout>
  );
}
