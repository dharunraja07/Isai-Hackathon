import { AlertCircle, Eye, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import ArtisanAvatar from '../../components/common/ArtisanAvatar';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';
import {
  KOTTRAVAI_ARTISAN_FALLBACK,
  getArtisanPhoto,
  handleImageError,
} from '../../utils/productImages';

const EMPTY_ARTISAN = {
  name: '',
  email: '',
  password: '',
  artisanCode: '',
  phone: '',
  skills: '',
  location: '',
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

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get('/artisans', {
        params: {
          page,
          limit: 12,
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
      email: artisan.user?.email || '',
      password: '',
      artisanCode: artisan.artisanCode || '',
      phone: artisan.phone || '',
      skills: (artisan.skills || []).join(', '),
      location: artisan.location || '',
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
        setFeedback({ type: 'success', text: 'Artisan profile updated successfully.' });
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

  async function handleDeleteArtisan() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/artisans/${deleteTarget._id}`);
      setFeedback({
        type: 'success',
        text: res.data?.message || `Artisan "${deleteTarget.name}" deleted.`,
      });
      setDeleteTarget(null);
      triggerReload();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to delete artisan.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  const assignedSum = (details?.assignments || []).reduce((s, a) => s + a.assignedQuantity, 0);
  const completedSum = (details?.assignments || []).reduce((s, a) => s + a.completedQuantity, 0);
  const perfPct = assignedSum > 0 ? Math.round((completedSum / assignedSum) * 100) : 0;

  return (
    <MainLayout title="Artisans">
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

        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <SearchBar
              value={search}
              onChange={(val) => {
                setLoading(true);
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search artisans by name, ID, or craft skill..."
              className="sm:w-80"
            />
            <select
              value={paymentTypeFilter}
              onChange={(e) => {
                setLoading(true);
                setPaymentTypeFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
            >
              <option value="">All Wage Models</option>
              <option value="Piece-rate">Piece-rate</option>
              <option value="Daily wage">Daily wage</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden xl:inline-block text-xs px-2.5 py-1 rounded-full bg-[#F0E9DC] text-[#78716C] border border-[#E3D8C8]">
              Demo Artisan Cluster Records
            </span>
            <Button onClick={openCreateModal} className="w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              Register Artisan
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-6 shadow-sm">
            <Loader label="Loading Kottravai artisan profiles..." />
          </div>
        ) : error ? (
          <div className="bg-[#FFFCF5] border border-[#DC2626]/30 rounded-2xl p-6 flex items-center gap-2 text-sm text-[#DC2626]">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        ) : artisans.length === 0 ? (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-12 text-center shadow-sm">
            <Users className="w-10 h-10 text-[#D4A373] mx-auto" />
            <p className="mt-3 text-sm font-semibold text-[#292524]">No artisans found</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {artisans.map((artisan) => (
              <div
                key={artisan._id}
                className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm hover:border-[#D4A373] transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <ArtisanAvatar
                      artisan={artisan}
                      className="w-14 h-14 rounded-2xl border border-[#D4A373]"
                      textClassName="text-lg"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-mono font-semibold text-[#8B4513]">
                          {artisan.artisanCode || 'KTV-ART'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            artisan.isActive
                              ? 'bg-[#52796F]/15 text-[#52796F]'
                              : 'bg-[#E3D8C8] text-[#78716C]'
                          }`}
                        >
                          {artisan.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <h3 className="mt-0.5 text-sm font-bold text-[#292524] truncate">
                        {artisan.name}
                      </h3>
                      <p className="text-xs text-[#78716C] flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {artisan.location || artisan.address || 'Tamil Nadu Cluster'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {(artisan.skills || []).slice(0, 3).map((sk) => (
                      <span
                        key={sk}
                        className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F0E9DC] text-[#8B4513] border border-[#E3D8C8]"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-[#F0E9DC]/60 border border-[#E3D8C8] rounded-xl p-2.5">
                    <div>
                      <p className="text-[#78716C]">Wage Model</p>
                      <p className="font-semibold text-[#292524]">{artisan.paymentType}</p>
                    </div>
                    <div>
                      <p className="text-[#78716C]">Contact</p>
                      <p className="font-medium text-[#292524] truncate">{artisan.phone}</p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#E3D8C8]">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="flex-1"
                    onClick={() => openProfile(artisan)}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View Profile
                  </Button>
                  <button
                    type="button"
                    onClick={() => openEditModal(artisan)}
                    className="p-2 rounded-xl border border-[#E3D8C8] text-[#78716C] hover:text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                    aria-label="Edit artisan"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(artisan)}
                    className="p-2 rounded-xl border border-[#E3D8C8] text-[#78716C] hover:text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                    aria-label="Delete artisan"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {pagination.totalPages > 1 && (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl px-4 py-3 flex items-center justify-between text-xs text-[#78716C]">
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex gap-2">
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

      {/* Add / Edit Artisan Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingArtisan ? 'Edit Artisan Profile' : 'Register Artisan'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className={inputClass}
              />
            </div>
            {!editingArtisan && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#78716C] mb-1">
                    Login Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="artisan@kottravai.in"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#78716C] mb-1">
                    Login Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="At least 6 characters"
                    className={inputClass}
                  />
                </div>
              </>
            )}
            {editingArtisan && formData.artisanCode && (
              <div>
                <label className="block text-xs font-medium text-[#78716C] mb-1">
                  Artisan ID (Auto-Generated)
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={formData.artisanCode}
                  className="w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#F0E9DC]/70 text-sm text-[#78716C] cursor-not-allowed"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Cluster Location
              </label>
              <input
                type="text"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="Tenkasi, Tamil Nadu"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Wage Model</label>
              <select
                value={formData.paymentType}
                onChange={(e) => setFormData({ ...formData, paymentType: e.target.value })}
                className={inputClass}
              >
                <option value="Piece-rate">Piece-rate</option>
                <option value="Daily wage">Daily wage</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Daily Wage Rate (INR)
              </label>
              <input
                type="number"
                min="0"
                value={formData.dailyWage}
                onChange={(e) => setFormData({ ...formData, dailyWage: e.target.value })}
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Craft Specializations (comma-separated)
              </label>
              <input
                type="text"
                required
                value={formData.skills}
                onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
                placeholder="Coconut Shell Craft, Soy Wax Candle Pouring"
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              {editingArtisan ? 'Save Changes' : 'Register Artisan'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Artisan Profile, Performance & Wage History Modal */}
      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={`Artisan Profile: ${details?.artisan?.name || ''}`}
        size="lg"
      >
        {detailLoading ? (
          <Loader label="Loading artisan profile & metrics..." />
        ) : details?.artisan ? (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8]">
              <div className="flex items-center gap-4">
                <ArtisanAvatar
                  artisan={details.artisan}
                  className="w-16 h-16 rounded-2xl border border-[#D4A373]"
                  textClassName="text-xl"
                />
                <div>
                  <p className="text-xs font-mono font-semibold text-[#8B4513]">
                    {details.artisan.artisanCode || 'KTV-ART'} · Demo Record
                  </p>
                  <h4 className="text-base font-bold text-[#292524]">{details.artisan.name}</h4>
                  <p className="text-xs text-[#78716C]">
                    {details.artisan.phone} • {details.artisan.location || details.artisan.address}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center bg-[#FFFCF5] border border-[#E3D8C8] rounded-xl p-2.5 text-xs">
                <div>
                  <p className="text-[#78716C]">Completed</p>
                  <p className="font-bold text-[#292524]">
                    {completedSum}/{assignedSum}
                  </p>
                </div>
                <div>
                  <p className="text-[#78716C]">Output %</p>
                  <p className="font-bold text-[#52796F]">{perfPct}%</p>
                </div>
                <div>
                  <p className="text-[#78716C]">Joining</p>
                  <p className="font-bold text-[#292524]">
                    {formatDate(details.artisan.joiningDate)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                  Assigned Craft Work
                </h5>
                {details.assignments?.length ? (
                  <div className="space-y-2">
                    {details.assignments.map((asg) => (
                      <div
                        key={asg._id}
                        className="p-3 rounded-xl bg-[#FFFCF5] border border-[#E3D8C8] text-xs flex items-center justify-between"
                      >
                        <div>
                          <p className="font-semibold text-[#292524]">
                            {asg.production?.product?.name || asg.production?.planNumber}
                          </p>
                          <p className="text-[#78716C]">
                            {asg.completedQuantity}/{asg.assignedQuantity} units ({asg.status})
                          </p>
                        </div>
                        <span className="font-semibold text-[#8B4513]">
                          {formatCurrency(asg.ratePerUnit)}/u
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C]">No craft assignments yet.</p>
                )}
              </div>

              <div>
                <h5 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                  Wage Payment History
                </h5>
                {details.payments?.length ? (
                  <div className="space-y-2">
                    {details.payments.map((pay) => (
                      <div
                        key={pay._id}
                        className="p-3 rounded-xl bg-[#FFFCF5] border border-[#E3D8C8] text-xs flex items-center justify-between"
                      >
                        <div>
                          <p className="font-semibold text-[#292524]">
                            {formatCurrency(pay.amount)}
                          </p>
                          <p className="text-[#78716C]">
                            {formatDate(pay.periodStart)} – {formatDate(pay.periodEnd)}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            pay.paymentStatus === 'Paid'
                              ? 'bg-[#52796F]/15 text-[#52796F]'
                              : 'bg-[#D97706]/15 text-[#D97706]'
                          }`}
                        >
                          {pay.paymentStatus}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C]">No wage records yet.</p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Artisan"
        size="sm"
      >
        <p className="text-sm text-[#78716C]">
          Are you sure you want to permanently delete{' '}
          <span className="font-semibold text-[#292524]">{deleteTarget?.name}</span>? This will
          remove their artisan profile and linked login account from the website.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={handleDeleteArtisan}>
            Delete Permanently
          </Button>
        </div>
      </Modal>
    </MainLayout>
  );
}
