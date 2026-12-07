import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Printer,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';
import {
  KOTTRAVAI_ARTISAN_FALLBACK,
  getArtisanPhoto,
  handleImageError,
} from '../../utils/productImages';

const PAYMENT_BADGE = {
  Pending: 'bg-[#D97706]/15 text-[#D97706]',
  Paid: 'bg-[#52796F]/15 text-[#52796F]',
  Cancelled: 'bg-[#DC2626]/15 text-[#DC2626]',
};

function createEmptyPaymentForm() {
  const start = new Date();
  start.setDate(start.getDate() - 7);
  return {
    artisan: '',
    workAssignment: '',
    periodStart: toInputDate(start),
    periodEnd: toInputDate(new Date()),
    rejectionPolicy: 'exclude_rejected',
    dailyWageRate: '',
    notes: '',
    markAsPaid: false,
  };
}

export default function Payments() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';
  const isArtisan = user?.role === 'Artisan';

  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({ totalPaid: 0, totalPending: 0 });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [artisans, setArtisans] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [formData, setFormData] = useState(createEmptyPaymentForm);
  const [preview, setPreview] = useState(null);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [receiptPayment, setReceiptPayment] = useState(null);

  useEffect(() => {
    let ignore = false;
    api
      .get('/payments', {
        params: {
          page,
          limit: 10,
          paymentStatus: statusFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setPayments(res.data?.data?.payments || []);
        setSummary(res.data?.data?.summary || { totalPaid: 0, totalPending: 0 });
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load payments.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, statusFilter, reloadKey]);

  useEffect(() => {
    if (!isAdmin) return;
    let ignore = false;
    Promise.all([
      api.get('/artisans', { params: { limit: 100 } }),
      api.get('/assignments', { params: { limit: 100 } }),
    ])
      .then(([artRes, asgRes]) => {
        if (ignore) return;
        setArtisans(artRes.data?.data?.artisans || []);
        setAssignments(asgRes.data?.data?.assignments || []);
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, [isAdmin, reloadKey]);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  const selectedArtisan = artisans.find((a) => a._id === formData.artisan);
  const artisanAssignments = assignments.filter(
    (a) => (a.artisan?._id || a.artisan) === formData.artisan
  );

  async function handlePreviewCalculation() {
    setFormError('');
    setPreview(null);
    setCalculating(true);
    try {
      const res = await api.post('/payments/calculate', {
        artisan: formData.artisan,
        workAssignment:
          selectedArtisan?.paymentType === 'Piece-rate' ? formData.workAssignment : undefined,
        periodStart: formData.periodStart,
        periodEnd: formData.periodEnd,
        rejectionPolicy: formData.rejectionPolicy,
        dailyWageRate:
          formData.dailyWageRate !== '' ? Number(formData.dailyWageRate) : undefined,
      });
      setPreview(res.data?.data?.calculation || null);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Unable to calculate wages.');
    } finally {
      setCalculating(false);
    }
  }

  async function handleCreatePayment(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.post('/payments', {
        artisan: formData.artisan,
        workAssignment:
          selectedArtisan?.paymentType === 'Piece-rate' ? formData.workAssignment : undefined,
        periodStart: formData.periodStart,
        periodEnd: formData.periodEnd,
        rejectionPolicy: formData.rejectionPolicy,
        dailyWageRate:
          formData.dailyWageRate !== '' ? Number(formData.dailyWageRate) : undefined,
        notes: formData.notes,
        markAsPaid: formData.markAsPaid,
      });
      setFeedback({ type: 'success', text: 'Artisan wage payment recorded.' });
      setCreateOpen(false);
      triggerReload();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to create payment.');
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkPaid(paymentId) {
    try {
      await api.patch(`/payments/${paymentId}/status`, { paymentStatus: 'Paid' });
      setFeedback({ type: 'success', text: 'Wage payout marked as Paid.' });
      triggerReload();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update payment status.',
      });
    }
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <MainLayout title={isArtisan ? 'My Payments' : 'Artisan Payments'}>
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

        {/* Wage Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[#78716C]">Completed Wage Payouts</p>
              <p className="mt-1 text-2xl font-bold text-[#52796F]">
                {formatCurrency(summary.totalPaid)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#52796F]/10 text-[#52796F] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[#78716C]">Pending Wage Payouts</p>
              <p className="mt-1 text-2xl font-bold text-[#D97706]">
                {formatCurrency(summary.totalPending)}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#D97706]/10 text-[#D97706] flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setLoading(true);
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
          >
            <option value="">All Payment Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Paid">Paid</option>
          </select>

          {isAdmin && (
            <Button
              onClick={() => {
                setFormData(createEmptyPaymentForm());
                setPreview(null);
                setFormError('');
                setCreateOpen(true);
              }}
              className="w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              Calculate & Pay Wages
            </Button>
          )}
        </div>

        {/* Payments Table */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading wage payouts..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : payments.length === 0 ? (
            <div className="p-12 text-center">
              <Wallet className="w-10 h-10 text-[#D4A373] mx-auto" />
              <p className="mt-3 text-sm font-semibold text-[#292524]">No wage records found</p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E3D8C8]">
                {payments.map((pay) => (
                  <div key={pay._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={getArtisanPhoto(pay.artisan)}
                          alt={pay.artisan?.name || 'Artisan'}
                          onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                          className="w-10 h-10 rounded-full object-cover border border-[#D4A373] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#292524] truncate">
                            {pay.artisan?.name || 'Artisan'}
                          </p>
                          <p className="text-xs text-[#78716C]">
                            {pay.paymentType} · {formatDate(pay.periodStart)} – {formatDate(pay.periodEnd)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                          PAYMENT_BADGE[pay.paymentStatus] || 'bg-[#F0E9DC] text-[#78716C]'
                        }`}
                      >
                        {pay.paymentStatus}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] p-3 text-xs">
                      <span className="text-[#78716C]">
                        {pay.paymentType === 'Piece-rate'
                          ? `${pay.payableUnits ?? 0} units × ${formatCurrency(pay.ratePerUnit || 0)}`
                          : `${pay.eligibleWorkingDays ?? 0} days × ${formatCurrency(pay.dailyWageRate || 0)}`}
                      </span>
                      <span className="text-base font-bold text-[#292524]">
                        {formatCurrency(pay.amount)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => setReceiptPayment(pay)}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Receipt
                      </Button>
                      {isAdmin && pay.paymentStatus === 'Pending' && (
                        <Button size="sm" className="flex-1" onClick={() => handleMarkPaid(pay._id)}>
                          Mark Paid
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                    <tr>
                      <th className="px-4 py-3">Artisan</th>
                      <th className="px-4 py-3">Model & Period</th>
                      <th className="px-4 py-3">Basis</th>
                      <th className="px-4 py-3">Payout Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3D8C8]">
                    {payments.map((pay) => (
                      <tr key={pay._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={getArtisanPhoto(pay.artisan)}
                              alt={pay.artisan?.name || 'Artisan'}
                              onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                              className="w-9 h-9 rounded-full object-cover border border-[#D4A373]"
                            />
                            <div>
                              <p className="font-semibold text-[#292524]">
                                {pay.artisan?.name || 'Artisan'}
                              </p>
                              <p className="text-xs text-[#78716C]">{pay.artisan?.phone || ''}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium text-[#292524]">{pay.paymentType}</p>
                          <p className="text-[#78716C]">
                            {formatDate(pay.periodStart)} – {formatDate(pay.periodEnd)}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#78716C]">
                          {pay.paymentType === 'Piece-rate'
                            ? `${pay.payableUnits ?? 0} units × ${formatCurrency(pay.ratePerUnit || 0)}`
                            : `${pay.eligibleWorkingDays ?? 0} days × ${formatCurrency(pay.dailyWageRate || 0)}`}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#292524]">
                          {formatCurrency(pay.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              PAYMENT_BADGE[pay.paymentStatus] || 'bg-[#F0E9DC] text-[#78716C]'
                            }`}
                          >
                            {pay.paymentStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setReceiptPayment(pay)}
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Receipt
                            </Button>
                            {isAdmin && pay.paymentStatus === 'Pending' && (
                              <Button size="sm" onClick={() => handleMarkPaid(pay._id)}>
                                Mark Paid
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

          {pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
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
      </div>

      {/* Calculate & Pay Wages Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Calculate Artisan Wage Payout"
        size="lg"
      >
        <form onSubmit={handleCreatePayment} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Artisan</label>
              <select
                required
                value={formData.artisan}
                onChange={(e) => {
                  setFormData({ ...formData, artisan: e.target.value, workAssignment: '' });
                  setPreview(null);
                }}
                className={inputClass}
              >
                <option value="">Select artisan...</option>
                {artisans.map((art) => (
                  <option key={art._id} value={art._id}>
                    {art.name} ({art.paymentType})
                  </option>
                ))}
              </select>
            </div>

            {selectedArtisan?.paymentType === 'Piece-rate' ? (
              <div>
                <label className="block text-xs font-medium text-[#78716C] mb-1">
                  Work Assignment
                </label>
                <select
                  required
                  value={formData.workAssignment}
                  onChange={(e) => setFormData({ ...formData, workAssignment: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Select assignment...</option>
                  {artisanAssignments.map((asg) => (
                    <option key={asg._id} value={asg._id}>
                      {asg.production?.planNumber} — {asg.completedQuantity} units @{' '}
                      {formatCurrency(asg.ratePerUnit)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#78716C] mb-1">
                  Daily Wage Rate Override (Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.dailyWageRate}
                  onChange={(e) => setFormData({ ...formData, dailyWageRate: e.target.value })}
                  placeholder={String(selectedArtisan?.dailyWage || 520)}
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Period Start</label>
              <input
                type="date"
                required
                value={formData.periodStart}
                onChange={(e) => setFormData({ ...formData, periodStart: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Period End</label>
              <input
                type="date"
                required
                value={formData.periodEnd}
                onChange={(e) => setFormData({ ...formData, periodEnd: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={
                !formData.artisan ||
                (selectedArtisan?.paymentType === 'Piece-rate' && !formData.workAssignment)
              }
              loading={calculating}
              onClick={handlePreviewCalculation}
            >
              Preview Calculation
            </Button>

            <label className="inline-flex items-center gap-2 text-xs text-[#292524] cursor-pointer">
              <input
                type="checkbox"
                checked={formData.markAsPaid}
                onChange={(e) => setFormData({ ...formData, markAsPaid: e.target.checked })}
                className="rounded border-[#E3D8C8] text-[#8B4513] focus:ring-[#8B4513]"
              />
              Mark immediately as Paid
            </label>
          </div>

          {preview && (
            <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8] text-xs space-y-1">
              <p className="font-bold text-[#8B4513] text-sm">
                Calculated Payout: {formatCurrency(preview.amount)}
              </p>
              <p className="text-[#78716C]">
                {preview.paymentType} •{' '}
                {preview.paymentType === 'Piece-rate'
                  ? `${preview.payableUnits ?? 0} units × ${formatCurrency(preview.ratePerUnit || 0)}`
                  : `${preview.eligibleWorkingDays ?? 0} eligible days × ${formatCurrency(preview.dailyWageRate || 0)}`}
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Notes</label>
            <input
              type="text"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="UPI / bank transfer note..."
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Payment Record
            </Button>
          </div>
        </form>
      </Modal>

      {/* Printable Wage Payment Receipt Modal */}
      <Modal
        isOpen={Boolean(receiptPayment)}
        onClose={() => setReceiptPayment(null)}
        title="Kottravai Artisan Wage Receipt"
        size="md"
      >
        {receiptPayment && (
          <div className="space-y-4">
            <div className="border-b border-[#E3D8C8] pb-3 flex items-start justify-between">
              <div>
                <h4 className="text-base font-bold text-[#8B4513]">Kottravai — ArtisanERP</h4>
                <p className="text-xs text-[#78716C]">
                  Revival of Heritage · Artisan Payout Voucher (Demo Record)
                </p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  PAYMENT_BADGE[receiptPayment.paymentStatus]
                }`}
              >
                {receiptPayment.paymentStatus}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8] text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#78716C]">Receipt #</span>
                <span className="font-mono font-semibold text-[#292524]">
                  {receiptPayment.paymentNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">Artisan Name</span>
                <span className="font-semibold text-[#292524]">
                  {receiptPayment.artisan?.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">Wage Model</span>
                <span className="font-semibold text-[#292524]">{receiptPayment.paymentType}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">Pay Period</span>
                <span className="font-semibold text-[#292524]">
                  {formatDate(receiptPayment.periodStart)} – {formatDate(receiptPayment.periodEnd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">Calculation</span>
                <span className="font-semibold text-[#292524]">
                  {receiptPayment.paymentType === 'Piece-rate'
                    ? `${receiptPayment.payableUnits ?? 0} units × ${formatCurrency(receiptPayment.ratePerUnit || 0)}`
                    : `${receiptPayment.eligibleWorkingDays ?? 0} days × ${formatCurrency(receiptPayment.dailyWageRate || 0)}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#78716C]">Remarks</span>
                <span className="text-[#292524]">{receiptPayment.notes || 'Standard payout'}</span>
              </div>
            </div>

            <div className="flex items-center justify-between p-4 rounded-2xl bg-[#FFFCF5] border border-[#E3D8C8]">
              <span className="text-sm font-semibold text-[#78716C]">Net Wage Paid / Payable</span>
              <span className="text-xl font-bold text-[#52796F]">
                {formatCurrency(receiptPayment.amount)}
              </span>
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <Button variant="secondary" onClick={() => setReceiptPayment(null)}>
                Close
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Print Receipt
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </MainLayout>
  );
}
