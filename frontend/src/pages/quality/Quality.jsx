import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Bar, Doughnut } from 'react-chartjs-2';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatDate, toInputDate } from '../../utils/formatters';
import { getProductImage, handleImageError } from '../../utils/productImages';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

const COMMON_DEFECTS = [
  'Surface cracks',
  'Polish finish issue',
  'Dimension variance',
  'Resin curing blemish',
  'Loose bamboo weave',
  'Packaging damage',
];

const REWORK_BADGE = {
  None: 'bg-[#52796F]/15 text-[#52796F]',
  'Pending Rework': 'bg-[#D97706]/15 text-[#D97706]',
  'In Rework': 'bg-[#8B4513]/15 text-[#8B4513]',
  'Rework Completed': 'bg-[#52796F]/15 text-[#52796F]',
};

function createEmptyInspection(reworkSource = null) {
  if (reworkSource) {
    const remaining = Math.max(
      0,
      reworkSource.reworkQuantity - (reworkSource.reworkInspectedQuantity || 0)
    );
    return {
      production: reworkSource.production?._id || '',
      inspectionType: 'Rework',
      parentQualityCheck: reworkSource._id,
      inspectedQuantity: String(remaining),
      acceptedQuantity: String(remaining),
      rejectedQuantity: '0',
      reworkQuantity: '0',
      defects: [],
      imageUrl: '',
      remarks: `Rework inspection for batch ${reworkSource.production?.planNumber || ''}`,
      inspectionDate: toInputDate(new Date()),
    };
  }
  return {
    production: '',
    inspectionType: 'Initial',
    parentQualityCheck: null,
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
        inspectionType: formData.inspectionType || 'Initial',
        parentQualityCheck: formData.parentQualityCheck || undefined,
        inspectedQuantity: Number(formData.inspectedQuantity),
        acceptedQuantity: Number(formData.acceptedQuantity),
        rejectedQuantity: Number(formData.rejectedQuantity),
        reworkQuantity: Number(formData.reworkQuantity || 0),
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

  const qualityScore = Math.max(0, 100 - Number(summary.overallDefectPercentage || 0)).toFixed(1);

  const defectCounts = {};
  for (const ck of checks) {
    for (const def of ck.defects || []) {
      defectCounts[def] = (defectCounts[def] || 0) + 1;
    }
  }
  const defectLabels = Object.keys(defectCounts);

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <MainLayout title="Quality Control">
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

        {/* Quality KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#78716C]">
              <span>Quality Score</span>
              <Award className="w-4 h-4 text-[#52796F]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#52796F]">{qualityScore}%</p>
          </div>
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#78716C]">
              <span>Inspected Units</span>
              <ClipboardCheck className="w-4 h-4 text-[#8B4513]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#292524]">{summary.totalInspected}</p>
          </div>
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#78716C]">
              <span>Accepted Units</span>
              <CheckCircle2 className="w-4 h-4 text-[#52796F]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#292524]">{summary.totalAccepted}</p>
          </div>
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#78716C]">
              <span>Pending Rework</span>
              <Wrench className="w-4 h-4 text-[#D97706]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#D97706]">{summary.pendingRework}</p>
          </div>
        </div>

        {/* Quality Analytics Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-[#292524]">Pass vs Reject Split</h3>
            <p className="text-xs text-[#78716C] mb-3">Craft quality ratio across inspected units</p>
            <div className="h-52 relative">
              {summary.totalInspected === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[#78716C]">
                  No inspections recorded yet
                </div>
              ) : (
                <Doughnut
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: 'bottom' } },
                  }}
                  data={{
                    labels: ['Accepted', 'Rejected / Rework'],
                    datasets: [
                      {
                        data: [summary.totalAccepted, summary.totalRejected],
                        backgroundColor: ['#52796F', '#DC2626'],
                        borderColor: '#FFFCF5',
                        borderWidth: 2,
                      },
                    ],
                  }}
                />
              )}
            </div>
          </div>

          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <h3 className="text-sm font-semibold text-[#292524]">Defect Observations</h3>
            <p className="text-xs text-[#78716C] mb-3">Frequency by handcrafted defect category</p>
            <div className="h-52 relative">
              {defectLabels.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[#52796F]">
                  Zero defect categories logged in current inspections
                </div>
              ) : (
                <Bar
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                  }}
                  data={{
                    labels: defectLabels,
                    datasets: [
                      {
                        label: 'Occurrences',
                        data: defectLabels.map((l) => defectCounts[l]),
                        backgroundColor: '#D97706',
                        borderRadius: 6,
                      },
                    ],
                  }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <select
            value={reworkFilter}
            onChange={(e) => {
              setLoading(true);
              setReworkFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
          >
            <option value="">All Rework Statuses</option>
            <option value="None">Passed (No Rework)</option>
            <option value="Pending Rework">Pending Rework</option>
            <option value="In Rework">In Rework</option>
            <option value="Rework Completed">Rework Completed</option>
          </select>

          <Button
            onClick={() => {
              setFormData(createEmptyInspection());
              setFormError('');
              setFormOpen(true);
            }}
            className="w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            Record Inspection
          </Button>
        </div>

        {/* Inspection Table */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading quality inspections..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : checks.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardCheck className="w-10 h-10 text-[#D4A373] mx-auto" />
              <p className="mt-3 text-sm font-semibold text-[#292524]">No inspections recorded</p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E3D8C8]">
                {checks.map((ck) => (
                  <div key={ck._id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={getProductImage(ck.production?.product)}
                          alt={ck.production?.product?.name || 'Product'}
                          onError={handleImageError()}
                          className="w-11 h-11 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#292524] truncate">
                            {ck.production?.product?.name || 'Kottravai Item'}
                          </p>
                          <p className="text-xs text-[#78716C]">
                            {ck.production?.planNumber || 'Batch'} · {formatDate(ck.inspectionDate)}
                          </p>
                        </div>
                      </div>
                      {ck.reworkStatus === 'None' ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#52796F]/15 text-[#52796F] shrink-0">
                          Passed
                        </span>
                      ) : ck.reworkStatus === 'Rework Completed' ? (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#52796F]/15 text-[#52796F] shrink-0">
                          Rework Passed
                        </span>
                      ) : (
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <select
                            value={ck.reworkStatus}
                            onChange={(e) => handleReworkChange(ck._id, e.target.value)}
                            className={`px-2 py-1 rounded-full text-[11px] font-semibold border border-[#E3D8C8] cursor-pointer ${
                              REWORK_BADGE[ck.reworkStatus] || 'bg-[#F0E9DC] text-[#78716C]'
                            }`}
                          >
                            <option value="Pending Rework">Pending Rework</option>
                            <option value="In Rework">In Rework</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(createEmptyInspection(ck));
                              setFormError('');
                              setFormOpen(true);
                            }}
                            className="text-[11px] font-semibold text-[#8B4513] underline cursor-pointer"
                          >
                            Inspect Rework
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] p-2.5 text-xs">
                      <div>
                        <p className="text-[#78716C]">Inspected</p>
                        <p className="font-bold text-[#292524]">{ck.inspectedQuantity}</p>
                      </div>
                      <div>
                        <p className="text-[#78716C]">Accepted</p>
                        <p className="font-bold text-[#52796F]">{ck.acceptedQuantity}</p>
                      </div>
                      <div>
                        <p className="text-[#78716C]">Rejected</p>
                        <p className="font-bold text-[#DC2626]">{ck.rejectedQuantity}</p>
                      </div>
                    </div>

                    {(ck.defects?.length > 0 || ck.remarks) && (
                      <div className="text-xs space-y-1">
                        {ck.defects?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {ck.defects.map((d) => (
                              <span
                                key={d}
                                className="px-2 py-0.5 rounded-full bg-[#D97706]/15 text-[#D97706] font-medium"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        )}
                        {ck.remarks && <p className="text-[#78716C]">{ck.remarks}</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                    <tr>
                      <th className="px-4 py-3">Date & Batch</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Inspected / Accepted / Rejected</th>
                      <th className="px-4 py-3">Defects & Remarks</th>
                      <th className="px-4 py-3">Inspector</th>
                      <th className="px-4 py-3">Rework Assignment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3D8C8]">
                    {checks.map((ck) => (
                      <tr key={ck._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#292524]">
                            {ck.production?.planNumber || 'Batch'}
                          </p>
                          <p className="text-xs text-[#78716C]">{formatDate(ck.inspectionDate)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={getProductImage(ck.production?.product)}
                              alt={ck.production?.product?.name || 'Product'}
                              onError={handleImageError()}
                              className="w-10 h-10 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                            />
                            <span className="font-medium text-[#292524]">
                              {ck.production?.product?.name || 'Kottravai Item'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-semibold text-[#292524]">
                            {ck.inspectedQuantity} inspected
                          </p>
                          <p className="text-[#52796F]">
                            {ck.acceptedQuantity} pass •{' '}
                            <span className="text-[#DC2626]">{ck.rejectedQuantity} reject</span>
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {ck.defects?.length ? (
                            <div className="flex flex-wrap gap-1 mb-1">
                              {ck.defects.map((d) => (
                                <span
                                  key={d}
                                  className="px-2 py-0.5 rounded-full bg-[#D97706]/15 text-[#D97706] font-medium"
                                >
                                  {d}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[#52796F] font-medium">No defects</span>
                          )}
                          <p className="text-[#78716C]">{ck.remarks || ''}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#78716C]">
                          {ck.checkedBy?.name || 'Cluster QC Lead'}
                        </td>
                        <td className="px-4 py-3">
                          {ck.reworkStatus === 'None' ? (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#52796F]/15 text-[#52796F]">
                              Passed
                            </span>
                          ) : ck.reworkStatus === 'Rework Completed' ? (
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#52796F]/15 text-[#52796F]">
                              Rework Completed
                            </span>
                          ) : (
                            <div className="flex flex-col items-start gap-1">
                              <select
                                value={ck.reworkStatus}
                                onChange={(e) => handleReworkChange(ck._id, e.target.value)}
                                className={`px-2.5 py-1 rounded-full text-xs font-semibold border border-[#E3D8C8] cursor-pointer ${
                                  REWORK_BADGE[ck.reworkStatus] || 'bg-[#F0E9DC] text-[#78716C]'
                                }`}
                              >
                                <option value="Pending Rework">Pending Rework</option>
                                <option value="In Rework">In Rework</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  setFormData(createEmptyInspection(ck));
                                  setFormError('');
                                  setFormOpen(true);
                                }}
                                className="text-[11px] font-semibold text-[#8B4513] hover:underline cursor-pointer"
                              >
                                Inspect Rework (
                                {Math.max(0, ck.reworkQuantity - (ck.reworkInspectedQuantity || 0))} left)
                              </button>
                            </div>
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

      {/* Record Inspection Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title="Record Kottravai Craft Inspection"
        size="lg"
      >
        <form onSubmit={handleCreateInspection} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Production Plan
              </label>
              <select
                required
                disabled={formData.inspectionType === 'Rework'}
                value={formData.production}
                onChange={(e) => setFormData({ ...formData, production: e.target.value })}
                className={inputClass}
              >
                <option value="">Select production batch in Quality Check...</option>
                {productions
                  .filter((p) => p.status === 'Quality Check' || p._id === formData.production)
                  .map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.planNumber} — {p.product?.name} ({p.completedQuantity}/{p.plannedQuantity})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Inspection Date
              </label>
              <input
                type="date"
                required
                value={formData.inspectionDate}
                onChange={(e) => setFormData({ ...formData, inspectionDate: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Inspected Units
              </label>
              <input
                type="number"
                min="1"
                required
                value={formData.inspectedQuantity}
                onChange={(e) => setFormData({ ...formData, inspectedQuantity: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Accepted Units
              </label>
              <input
                type="number"
                min="0"
                required
                value={formData.acceptedQuantity}
                onChange={(e) => setFormData({ ...formData, acceptedQuantity: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Rejected Units
              </label>
              <input
                type="number"
                min="0"
                required
                value={formData.rejectedQuantity}
                onChange={(e) => setFormData({ ...formData, rejectedQuantity: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Rework Units
              </label>
              <input
                type="number"
                min="0"
                value={formData.reworkQuantity}
                onChange={(e) => setFormData({ ...formData, reworkQuantity: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#78716C] mb-2">
              Quality Inspection Checklist (Observed Defects)
            </p>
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
                        ? 'bg-[#8B4513] text-white border-[#8B4513]'
                        : 'bg-[#F0E9DC] text-[#292524] border-[#E3D8C8]'
                    }`}
                  >
                    {defect}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Remarks</label>
            <textarea
              rows={2}
              value={formData.remarks}
              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              placeholder="Natural coconut polish smoothness, moisture check, box strength..."
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2">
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
