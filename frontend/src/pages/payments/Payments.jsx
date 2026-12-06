import { AlertCircle, CheckCircle2, Clock, Plus, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';

const PAYMENT_BADGE = {
  Pending: 'bg-amber-50 text-[#F59E0B]',
  Paid: 'bg-emerald-50 text-[#22C55E]',
  Cancelled: 'bg-red-50 text-[#EF4444]',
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
      setFeedback({ type: 'success', text: 'Artisan payment record created.' });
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
      setFeedback({ type: 'success', text: 'Payment marked as Paid.' });
      triggerReload();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update payment status.',
      });
    }
  }

  return (
    <MainLayout title={isArtisan ? 'My Payments' : 'Artisan Payments'}>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Total Paid</span>
              <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">
              {formatCurrency(summary.totalPaid)}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Pending Payments</span>
              <Clock className="w-4 h-4 text-[#F59E0B]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">
              {formatCurrency(summary.totalPending)}
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setLoading(true);
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB] sm:w-56"
          >
            <option value="">All Payment Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Paid">Paid</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {isAdmin && (
            <Button
              className="w-full sm:w-auto"
              onClick={() => {
                setFormData(createEmptyPaymentForm());
                setPreview(null);
                setFormError('');
                setCreateOpen(true);
              }}
            >
              <Plus className="w-4 h-4" />
              Generate Payment
            </Button>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading payments..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : payments.length === 0 ? (
            <div className="p-12 text-center">
              <Wallet className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#111827]">No payment records yet</p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {payments.map((pay) => (
                  <div key={pay._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111827]">{pay.paymentNumber}</p>
                        <p className="text-xs text-[#6B7280]">
                          {!isArtisan ? `${pay.artisan?.name || '—'} • ` : ''}
                          {pay.paymentType}
                        </p>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          PAYMENT_BADGE[pay.paymentStatus] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {pay.paymentStatus}
                      </span>
                    </div>

                    <div className="flex items-center justify-between rounded-lg bg-slate-50 p-2.5 text-xs">
                      <span className="text-[#6B7280]">
                        {pay.paymentType === 'Piece-rate'
                          ? `${pay.payableUnits} units × ${formatCurrency(pay.ratePerUnit)}`
                          : `${pay.eligibleWorkingDays} days × ${formatCurrency(
                              pay.dailyWageRate
                            )}`}
                      </span>
                      <span className="font-bold text-sm text-[#111827]">
                        {formatCurrency(pay.amount)}
                      </span>
                    </div>

                    {isAdmin && pay.paymentStatus === 'Pending' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={() => handleMarkPaid(pay._id)}
                      >
                        Mark Paid
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-6 py-3">Payment #</th>
                      {!isArtisan && <th className="px-6 py-3">Artisan</th>}
                      <th className="px-6 py-3">Type</th>
                      <th className="px-6 py-3">Calculation</th>
                      <th className="px-6 py-3">Amount</th>
                      <th className="px-6 py-3">Status</th>
                      {isAdmin && <th className="px-6 py-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {payments.map((pay) => (
                      <tr key={pay._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5">
                          <p className="font-semibold text-[#111827]">{pay.paymentNumber}</p>
                          <p className="text-xs text-[#6B7280]">
                            {formatDate(pay.periodStart)} – {formatDate(pay.periodEnd)}
                          </p>
                        </td>
                        {!isArtisan && (
                          <td className="px-6 py-3.5 text-[#111827]">
                            {pay.artisan?.name || '—'}
                          </td>
                        )}
                        <td className="px-6 py-3.5 text-[#6B7280]">{pay.paymentType}</td>
                        <td className="px-6 py-3.5 text-xs text-[#6B7280]">
                          {pay.paymentType === 'Piece-rate'
                            ? `${pay.payableUnits} units × ${formatCurrency(pay.ratePerUnit)}`
                            : `${pay.eligibleWorkingDays} days × ${formatCurrency(
                                pay.dailyWageRate
                              )}`}
                        </td>
                        <td className="px-6 py-3.5 font-bold text-[#111827]">
                          {formatCurrency(pay.amount)}
                        </td>
                        <td className="px-6 py-3.5">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              PAYMENT_BADGE[pay.paymentStatus] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {pay.paymentStatus}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="px-6 py-3.5 text-right">
                            {pay.paymentStatus === 'Pending' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleMarkPaid(pay._id)}
                              >
                                Mark Paid
                              </Button>
                            ) : (
                              <span className="text-xs text-[#6B7280]">
                                {pay.paymentDate ? formatDate(pay.paymentDate) : '—'}
                              </span>
                            )}
                          </td>
                        )}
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
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Calculate & Generate Artisan Payment"
        subtitle="Wages are calculated strictly on the backend from completed work or attendance."
        size="lg"
      >
        <form onSubmit={handleCreatePayment} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#111827]">Artisan *</label>
            <select
              required
              value={formData.artisan}
              onChange={(e) => {
                setPreview(null);
                setFormData({ ...formData, artisan: e.target.value, workAssignment: '' });
              }}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="">Select artisan...</option>
              {artisans.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.name} ({a.paymentType})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Period Start *</label>
              <input
                type="date"
                required
                value={formData.periodStart}
                onChange={(e) => {
                  setPreview(null);
                  setFormData({ ...formData, periodStart: e.target.value });
                }}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">Period End *</label>
              <input
                type="date"
                required
                value={formData.periodEnd}
                onChange={(e) => {
                  setPreview(null);
                  setFormData({ ...formData, periodEnd: e.target.value });
                }}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          {selectedArtisan?.paymentType === 'Piece-rate' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#111827]">
                  Work Assignment *
                </label>
                <select
                  required
                  value={formData.workAssignment}
                  onChange={(e) => {
                    setPreview(null);
                    setFormData({ ...formData, workAssignment: e.target.value });
                  }}
                  className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  <option value="">Select assignment...</option>
                  {artisanAssignments.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.production?.planNumber} — {a.completedQuantity}/{a.assignedQuantity} units
                      (₹{a.ratePerUnit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#111827]">
                  Rejection Eligibility Policy
                </label>
                <select
                  value={formData.rejectionPolicy}
                  onChange={(e) => {
                    setPreview(null);
                    setFormData({ ...formData, rejectionPolicy: e.target.value });
                  }}
                  className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  <option value="exclude_rejected">Exclude rejected units</option>
                  <option value="half_for_rejected">Pay 50% for rejected units</option>
                  <option value="pay_all_completed">Pay all completed units</option>
                </select>
              </div>
            </div>
          )}

          {selectedArtisan?.paymentType === 'Daily wage' && selectedArtisan.dailyWage === 0 && (
            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Daily Wage Rate (₹)
              </label>
              <input
                type="number"
                min="0"
                value={formData.dailyWageRate}
                onChange={(e) => setFormData({ ...formData, dailyWageRate: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          )}

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-sm">
              {preview ? (
                <div>
                  <p className="font-semibold text-[#111827]">
                    Calculated Wage: {formatCurrency(preview.amount)}
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    {preview.paymentType === 'Piece-rate'
                      ? `${preview.payableUnits} payable units × ${formatCurrency(
                          preview.ratePerUnit
                        )}`
                      : `${preview.eligibleWorkingDays} eligible working days × ${formatCurrency(
                          preview.dailyWageRate
                        )}`}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#6B7280]">
                  Click &ldquo;Calculate Wages&rdquo; to preview the server calculation.
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={calculating}
              disabled={!formData.artisan}
              onClick={handlePreviewCalculation}
            >
              Calculate Wages
            </Button>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={formData.markAsPaid}
              onChange={(e) => setFormData({ ...formData, markAsPaid: e.target.checked })}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            Mark payment as Paid immediately
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Generate Payment
            </Button>
          </div>
        </form>
      </Modal>
    </MainLayout>
  );
}
