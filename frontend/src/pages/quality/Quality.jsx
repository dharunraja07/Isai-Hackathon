import { AlertCircle, CheckCircle2, ClipboardCheck, Plus, ShieldAlert, Wrench } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatDate, toInputDate } from '../../utils/formatters';

const COMMON_DEFECTS = [
  'Poor stitching',
  'Incorrect dimensions',
  'Fabric damage',
  'Colour mismatch',
  'Improper finishing',
];

const REWORK_BADGE = {
  None: 'bg-slate-100 text-slate-600',
  'Pending Rework': 'bg-amber-50 text-[#F59E0B]',
  'In Rework': 'bg-blue-50 text-[#2563EB]',
  'Rework Completed': 'bg-emerald-50 text-[#22C55E]',
};

function createEmptyInspection() {
  return {
    production: '',
    inspectedQuantity: '',
    acceptedQuantity: '',
    rejectedQuantity: '0',
    reworkQuantity: '0',
    defects: [],
    imageUrl: '',
    remarks: '',
    inspectionDate: toInputDate(new Date()),
  };
}

export default function Quality() {
  const [checks, setChecks] = useState([]);
  const [summary, setSummary] = useState({
    totalInspected: 0,
    totalAccepted: 0,
    totalRejected: 0,
    pendingRework: 0,
    overallDefectPercentage: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [reworkFilter, setReworkFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [productions, setProductions] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [formData, setFormData] = useState(createEmptyInspection);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get('/quality', {
        params: {
          page,
          limit: 10,
          reworkStatus: reworkFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setChecks(res.data?.data?.qualityChecks || []);
        setSummary(
          res.data?.data?.summary || {
            totalInspected: 0,
            totalAccepted: 0,
            totalRejected: 0,
            pendingRework: 0,
            overallDefectPercentage: 0,
          }
        );
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load quality inspections.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, reworkFilter, reloadKey]);

  useEffect(() => {
    let ignore = false;
    api
      .get('/productions', { params: { limit: 100 } })
      .then((res) => {
        if (!ignore) setProductions(res.data?.data?.productions || []);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  const triggerReload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  function toggleDefect(defect) {
    setFormData((prev) => {
      const exists = prev.defects.includes(defect);
      return {
        ...prev,
        defects: exists ? prev.defects.filter((d) => d !== defect) : [...prev.defects, defect],
      };
    });
  }

  async function handleCreateInspection(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.post('/quality', {
        production: formData.production,
        inspectedQuantity: Number(formData.inspectedQuantity),
        acceptedQuantity: Number(formData.acceptedQuantity),
        rejectedQuantity: Number(formData.rejectedQuantity),
        reworkQuantity: Number(formData.reworkQuantity || formData.rejectedQuantity),
        defects: formData.defects,
        images: formData.imageUrl.trim() ? [formData.imageUrl.trim()] : [],
        remarks: formData.remarks,
        inspectionDate: formData.inspectionDate,
      });
      setFeedback({ type: 'success', text: 'Quality inspection recorded successfully.' });
      setFormOpen(false);
      triggerReload();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to record inspection.');
    } finally {
      setSaving(false);
    }
  }

  async function handleReworkChange(checkId, reworkStatus) {
    try {
      await api.patch(`/quality/${checkId}/rework`, { reworkStatus });
      setFeedback({ type: 'success', text: `Rework status updated to "${reworkStatus}".` });
      triggerReload();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update rework status.',
      });
    }
  }

  return (
    <MainLayout title="Quality Control">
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

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Inspected Units</span>
              <ClipboardCheck className="w-4 h-4 text-[#2563EB]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{summary.totalInspected}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Accepted Units</span>
              <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{summary.totalAccepted}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Defect Rate</span>
              <ShieldAlert className="w-4 h-4 text-[#EF4444]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">
              {summary.overallDefectPercentage}%
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Pending Rework</span>
              <Wrench className="w-4 h-4 text-[#F59E0B]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{summary.pendingRework}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <select
            value={reworkFilter}
            onChange={(e) => {
              setLoading(true);
              setReworkFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB] sm:w-64"
          >
            <option value="">All Rework Statuses</option>
            <option value="Pending Rework">Pending Rework</option>
            <option value="In Rework">In Rework</option>
            <option value="Rework Completed">Rework Completed</option>
            <option value="None">No Rework Needed</option>
          </select>

          <Button
            className="w-full sm:w-auto"
            onClick={() => {
              setFormData(createEmptyInspection());
              setFormError('');
              setFormOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Record Inspection
          </Button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading quality inspections..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : checks.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#111827]">No inspections recorded yet</p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Record quality checks to move accepted units to finished stock and track rework.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {checks.map((chk) => (
                  <div key={chk._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#111827]">
                          {chk.production?.planNumber || '—'}
                        </p>
                        <p className="text-xs text-[#6B7280]">
                          {chk.production?.product?.name || ''} • {formatDate(chk.inspectionDate)}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-[#111827] bg-slate-100 px-2 py-0.5 rounded-full">
                        {chk.defectPercentage}% defect
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <p className="text-[#6B7280]">Inspected</p>
                        <p className="font-semibold text-[#111827]">{chk.inspectedQuantity}</p>
                      </div>
                      <div>
                        <p className="text-[#6B7280]">Accepted</p>
                        <p className="font-semibold text-[#22C55E]">{chk.acceptedQuantity}</p>
                      </div>
                      <div>
                        <p className="text-[#6B7280]">Rejected</p>
                        <p className="font-semibold text-[#EF4444]">{chk.rejectedQuantity}</p>
                      </div>
                    </div>

                    {(chk.defects || []).length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {chk.defects.map((d) => (
                          <span
                            key={d}
                            className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-[#111827]"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    )}

                    {chk.reworkStatus !== 'None' && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-xs text-[#6B7280]">Rework Status:</span>
                        <select
                          value={chk.reworkStatus}
                          onChange={(e) => handleReworkChange(chk._id, e.target.value)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border border-slate-200 cursor-pointer ${
                            REWORK_BADGE[chk.reworkStatus] || ''
                          }`}
                        >
                          <option value="Pending Rework">Pending Rework</option>
                          <option value="In Rework">In Rework</option>
                          <option value="Rework Completed">Rework Completed</option>
                        </select>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-6 py-3">Date</th>
                      <th className="px-6 py-3">Plan & Product</th>
                      <th className="px-6 py-3">Inspected</th>
                      <th className="px-6 py-3">Accepted / Rejected</th>
                      <th className="px-6 py-3">Defect %</th>
                      <th className="px-6 py-3">Defects</th>
                      <th className="px-6 py-3">Rework</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {checks.map((chk) => (
                      <tr key={chk._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5 text-xs text-[#6B7280]">
                          {formatDate(chk.inspectionDate)}
                        </td>
                        <td className="px-6 py-3.5">
                          <p className="font-semibold text-[#111827]">
                            {chk.production?.planNumber || '—'}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            {chk.production?.product?.name || ''}
                          </p>
                        </td>
                        <td className="px-6 py-3.5 font-medium text-[#111827]">
                          {chk.inspectedQuantity}
                        </td>
                        <td className="px-6 py-3.5 text-xs">
                          <span className="text-[#22C55E] font-semibold">
                            {chk.acceptedQuantity} accepted
                          </span>
                          <span className="text-slate-300 mx-1.5">/</span>
                          <span className="text-[#EF4444] font-semibold">
                            {chk.rejectedQuantity} rejected
                          </span>
                        </td>
                        <td className="px-6 py-3.5 font-semibold text-[#111827]">
                          {chk.defectPercentage}%
                        </td>
                        <td className="px-6 py-3.5">
                          <div className="flex flex-wrap gap-1">
                            {(chk.defects || []).length === 0 ? (
                              <span className="text-xs text-[#6B7280]">—</span>
                            ) : (
                              chk.defects.map((d) => (
                                <span
                                  key={d}
                                  className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-[#111827]"
                                >
                                  {d}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-3.5">
                          {chk.reworkStatus === 'None' ? (
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${REWORK_BADGE.None}`}
                            >
                              None
                            </span>
                          ) : (
                            <select
                              value={chk.reworkStatus}
                              onChange={(e) => handleReworkChange(chk._id, e.target.value)}
                              className={`px-2.5 py-1 rounded-full text-xs font-semibold border border-slate-200 cursor-pointer ${
                                REWORK_BADGE[chk.reworkStatus] || ''
                              }`}
                            >
                              <option value="Pending Rework">Pending Rework</option>
                              <option value="In Rework">In Rework</option>
                              <option value="Rework Completed">Rework Completed</option>
                            </select>
                          )}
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
        title="Record Quality Inspection"
        subtitle="Accepted units are added to finished inventory; rejected units are tracked for rework."
        size="lg"
      >
        <form onSubmit={handleCreateInspection} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Production Plan *</label>
              <select
                required
                value={formData.production}
                onChange={(e) => setFormData({ ...formData, production: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">Select production plan...</option>
                {productions.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.planNumber} — {p.product?.name} ({p.completedQuantity}/{p.plannedQuantity})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Inspection Date *
              </label>
              <input
                type="date"
                required
                value={formData.inspectionDate}
                onChange={(e) => setFormData({ ...formData, inspectionDate: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#111827]">Inspected *</label>
              <input
                type="number"
                min="1"
                required
                value={formData.inspectedQuantity}
                onChange={(e) => setFormData({ ...formData, inspectedQuantity: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827]">Accepted *</label>
              <input
                type="number"
                min="0"
                required
                value={formData.acceptedQuantity}
                onChange={(e) => setFormData({ ...formData, acceptedQuantity: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827]">Rejected *</label>
              <input
                type="number"
                min="0"
                required
                value={formData.rejectedQuantity}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    rejectedQuantity: e.target.value,
                    reworkQuantity: e.target.value,
                  })
                }
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111827]">For Rework</label>
              <input
                type="number"
                min="0"
                value={formData.reworkQuantity}
                onChange={(e) => setFormData({ ...formData, reworkQuantity: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827] mb-2">Defect Reasons</label>
            <div className="flex flex-wrap gap-2">
              {COMMON_DEFECTS.map((defect) => {
                const selected = formData.defects.includes(defect);
                return (
                  <button
                    key={defect}
                    type="button"
                    onClick={() => toggleDefect(defect)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                      selected
                        ? 'bg-red-50 border-red-300 text-[#EF4444]'
                        : 'bg-white border-slate-200 text-[#6B7280] hover:border-slate-300'
                    }`}
                  >
                    {defect}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">
              Inspection Image URL (optional)
            </label>
            <input
              type="url"
              value={formData.imageUrl}
              onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
              placeholder="https://..."
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Remarks</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="Notes on stitching, colour consistency, or rework instructions..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Inspection
            </Button>
          </div>
        </form>
      </Modal>
    </MainLayout>
  );
}
