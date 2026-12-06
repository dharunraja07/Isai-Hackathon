import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Eye,
  Factory,
  History,
  Plus,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';

const PRODUCTION_STATUSES = [
  'Planned',
  'Materials Pending',
  'Ready',
  'In Progress',
  'Quality Check',
  'Completed',
];

const PLAN_BADGE = {
  Planned: 'bg-slate-100 text-slate-700',
  'Materials Pending': 'bg-amber-50 text-[#F59E0B]',
  Ready: 'bg-blue-50 text-[#2563EB]',
  'In Progress': 'bg-indigo-50 text-indigo-600',
  'Quality Check': 'bg-purple-50 text-purple-600',
  Completed: 'bg-emerald-50 text-[#22C55E]',
};

const ASSIGNMENT_BADGE = {
  Assigned: 'bg-slate-100 text-slate-700',
  'In Progress': 'bg-blue-50 text-[#2563EB]',
  Completed: 'bg-emerald-50 text-[#22C55E]',
};

function createEmptyPlanForm() {
  const end = new Date();
  end.setDate(end.getDate() + 10);
  return {
    order: '',
    product: '',
    plannedQuantity: '',
    startDate: toInputDate(new Date()),
    expectedEndDate: toInputDate(end),
  };
}

export default function Production() {
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const [activeTab, setActiveTab] = useState(isArtisan ? 'assignments' : 'plans');

  const [productions, setProductions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(!isArtisan);
  const [error, setError] = useState('');

  const [assignments, setAssignments] = useState([]);
  const [asgLoading, setAsgLoading] = useState(isArtisan);

  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [artisans, setArtisans] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [planForm, setPlanForm] = useState(createEmptyPlanForm);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [nextPlanStatus, setNextPlanStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingPlanStatus, setUpdatingPlanStatus] = useState(false);
  const [detailError, setDetailError] = useState('');

  const [assignForm, setAssignForm] = useState({
    artisan: '',
    assignedQuantity: '',
    ratePerUnit: '35',
    notes: '',
  });
  const [assigning, setAssigning] = useState(false);

  const [progressTarget, setProgressTarget] = useState(null);
  const [progressValue, setProgressValue] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressError, setProgressError] = useState('');

  useEffect(() => {
    if (isArtisan) return;
    let ignore = false;
    api
      .get('/productions', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          status: statusFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setProductions(res.data?.data?.productions || []);
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load production plans.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [isArtisan, page, search, statusFilter, reloadKey]);

  useEffect(() => {
    if (!isArtisan && activeTab !== 'assignments') return;
    let ignore = false;
    api
      .get('/assignments', { params: { limit: 50 } })
      .then((res) => {
        if (ignore) return;
        setAssignments(res.data?.data?.assignments || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setAsgLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [isArtisan, activeTab, reloadKey]);

  useEffect(() => {
    if (isArtisan) return;
    let ignore = false;
    Promise.all([
      api.get('/orders', { params: { limit: 100 } }),
      api.get('/products', { params: { limit: 100 } }),
      api.get('/artisans'),
    ])
      .then(([ordRes, prodRes, artRes]) => {
        if (ignore) return;
        setOrders(ordRes.data?.data?.orders || []);
        setProducts(prodRes.data?.data?.products || []);
        setArtisans(artRes.data?.data?.artisans || []);
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, [isArtisan, reloadKey]);

  const triggerReload = useCallback(() => {
    if (!isArtisan) setLoading(true);
    if (isArtisan || activeTab === 'assignments') setAsgLoading(true);
    setReloadKey((k) => k + 1);
  }, [isArtisan, activeTab]);

  const confirmedOrders = orders.filter(
    (o) => !['Pending', 'Cancelled', 'Delivered'].includes(o.status)
  );
  const selectedOrder = confirmedOrders.find((o) => o._id === planForm.order);
  const selectedProduct = products.find((p) => p._id === planForm.product);

  const previewRequirements =
    selectedProduct?.materialRecipe?.map((entry) => {
      const qty = Number(planForm.plannedQuantity) || 0;
      const required = Math.round(entry.quantityPerUnit * qty * 1000) / 1000;
      const available = entry.material?.availableStock ?? 0;
      const shortage = Math.max(0, Math.round((required - available) * 1000) / 1000);
      return {
        name: entry.material?.name || 'Material',
        unit: entry.material?.unit || '',
        required,
        available,
        shortage,
      };
    }) || [];

  async function handleCreatePlan(e) {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      const res = await api.post('/productions', {
        ...planForm,
        plannedQuantity: Number(planForm.plannedQuantity),
      });
      const shortages = res.data?.data?.materialAnalysis?.shortages || [];
      setFeedback({
        type: 'success',
        text:
          shortages.length > 0
            ? `Created plan ${res.data.data.production.planNumber} (${shortages.length} material shortage(s) flagged).`
            : `Created plan ${res.data.data.production.planNumber} — Ready for production.`,
      });
      setCreateOpen(false);
      triggerReload();
    } catch (err) {
      setCreateError(err.response?.data?.message || 'Failed to create production plan.');
    } finally {
      setCreating(false);
    }
  }

  async function openPlanDetails(planId) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await api.get(`/productions/${planId}`);
      const payload = res.data?.data;
      setDetailData(payload);
      setNextPlanStatus(payload?.production?.status || 'Planned');
      setStatusNote('');
    } catch (err) {
      setDetailError(err.response?.data?.message || 'Failed to load plan details.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleStatusUpdate(e) {
    e.preventDefault();
    if (!detailData?.production) return;
    setDetailError('');
    setUpdatingPlanStatus(true);
    try {
      await api.patch(`/productions/${detailData.production._id}/status`, {
        status: nextPlanStatus,
        note: statusNote.trim(),
      });
      setFeedback({ type: 'success', text: `Updated status to ${nextPlanStatus}.` });
      await openPlanDetails(detailData.production._id);
      triggerReload();
    } catch (err) {
      setDetailError(err.response?.data?.message || 'Unable to update production status.');
    } finally {
      setUpdatingPlanStatus(false);
    }
  }

  async function handleAssignArtisan(e) {
    e.preventDefault();
    if (!detailData?.production) return;
    setDetailError('');
    setAssigning(true);
    try {
      await api.post('/assignments', {
        production: detailData.production._id,
        artisan: assignForm.artisan,
        assignedQuantity: Number(assignForm.assignedQuantity),
        ratePerUnit: Number(assignForm.ratePerUnit),
        notes: assignForm.notes,
      });
      setAssignForm({ artisan: '', assignedQuantity: '', ratePerUnit: '35', notes: '' });
      await openPlanDetails(detailData.production._id);
      triggerReload();
    } catch (err) {
      setDetailError(err.response?.data?.message || 'Unable to assign artisan.');
    } finally {
      setAssigning(false);
    }
  }

  async function handleUpdateProgress(e) {
    e.preventDefault();
    if (!progressTarget) return;
    setProgressError('');
    setSavingProgress(true);
    try {
      await api.patch(`/assignments/${progressTarget._id}/progress`, {
        completedQuantity: Number(progressValue),
      });
      setFeedback({ type: 'success', text: 'Work progress updated.' });
      setProgressTarget(null);
      if (detailData?.production?._id) {
        await openPlanDetails(detailData.production._id);
      }
      triggerReload();
    } catch (err) {
      setProgressError(err.response?.data?.message || 'Unable to update progress.');
    } finally {
      setSavingProgress(false);
    }
  }

  const totalAssignedInDetail = (detailData?.assignments || []).reduce(
    (sum, a) => sum + a.assignedQuantity,
    0
  );
  const unassignedInDetail = detailData?.production
    ? Math.max(0, detailData.production.plannedQuantity - totalAssignedInDetail)
    : 0;

  return (
    <MainLayout title={isArtisan ? 'My Work Assignments' : 'Production Planning'}>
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

        {!isArtisan && (
          <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'plans'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Factory className="w-4 h-4" />
              Production Plans
            </button>
            <button
              type="button"
              onClick={() => {
                setAsgLoading(true);
                setActiveTab('assignments');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'assignments'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              Artisan Assignments
            </button>
          </div>
        )}

        {!isArtisan && activeTab === 'plans' ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                <SearchBar
                  value={search}
                  onChange={(val) => {
                    setLoading(true);
                    setSearch(val);
                    setPage(1);
                  }}
                  placeholder="Search by plan #, order #, or product..."
                  className="sm:w-80"
                />
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setLoading(true);
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  <option value="">All Statuses</option>
                  {PRODUCTION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                className="w-full sm:w-auto"
                onClick={() => {
                  setPlanForm(createEmptyPlanForm());
                  setCreateError('');
                  setCreateOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                New Production Plan
              </Button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {loading ? (
                <Loader label="Loading production plans..." />
              ) : error ? (
                <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
                  <AlertCircle className="w-4 h-4" />
                  <span>{error}</span>
                </div>
              ) : productions.length === 0 ? (
                <div className="p-12 text-center">
                  <Factory className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="mt-3 text-sm font-medium text-[#111827]">
                    No production plans yet
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Confirm a customer order first, then create a production plan to calculate
                    material needs and assign artisans.
                  </p>
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100">
                    {productions.map((plan) => {
                      const pct = Math.min(
                        100,
                        Math.round((plan.completedQuantity / plan.plannedQuantity) * 100)
                      );
                      return (
                        <div key={plan._id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#111827]">{plan.planNumber}</p>
                              <p className="text-xs text-[#6B7280] truncate">
                                {plan.product?.name} • {plan.order?.orderNumber || '—'}
                              </p>
                            </div>
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                                PLAN_BADGE[plan.status] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {plan.status}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium text-[#111827]">
                                Progress: {plan.completedQuantity}/{plan.plannedQuantity}
                              </span>
                              <span className="text-[#6B7280]">
                                Target: {formatDate(plan.expectedEndDate)}
                              </span>
                            </div>
                            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#2563EB] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant="secondary"
                            className="w-full"
                            onClick={() => openPlanDetails(plan._id)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Manage Plan & Artisans
                          </Button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                          <th className="px-6 py-3">Plan #</th>
                          <th className="px-6 py-3">Order & Customer</th>
                          <th className="px-6 py-3">Product</th>
                          <th className="px-6 py-3">Progress</th>
                          <th className="px-6 py-3">Target Date</th>
                          <th className="px-6 py-3">Status</th>
                          <th className="px-6 py-3 text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {productions.map((plan) => {
                          const pct = Math.min(
                            100,
                            Math.round((plan.completedQuantity / plan.plannedQuantity) * 100)
                          );
                          return (
                            <tr key={plan._id} className="hover:bg-slate-50/60">
                              <td className="px-6 py-3.5 font-semibold text-[#111827]">
                                {plan.planNumber}
                              </td>
                              <td className="px-6 py-3.5">
                                <p className="font-medium text-[#111827]">
                                  {plan.order?.orderNumber || '—'}
                                </p>
                                <p className="text-xs text-[#6B7280]">
                                  {plan.order?.customer?.name || ''}
                                </p>
                              </td>
                              <td className="px-6 py-3.5 text-[#111827]">{plan.product?.name}</td>
                              <td className="px-6 py-3.5">
                                <div className="w-32">
                                  <div className="flex justify-between text-xs mb-1">
                                    <span className="font-medium text-[#111827]">
                                      {plan.completedQuantity}/{plan.plannedQuantity}
                                    </span>
                                    <span className="text-[#6B7280]">{pct}%</span>
                                  </div>
                                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-[#2563EB] rounded-full"
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-3.5 text-[#6B7280]">
                                {formatDate(plan.expectedEndDate)}
                              </td>
                              <td className="px-6 py-3.5">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                    PLAN_BADGE[plan.status] || 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {plan.status}
                                </span>
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => openPlanDetails(plan._id)}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Details
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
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
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            {asgLoading ? (
              <Loader label="Loading work assignments..." />
            ) : assignments.length === 0 ? (
              <div className="p-12 text-center">
                <ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="mt-3 text-sm font-medium text-[#111827]">No work assignments yet</p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  {isArtisan
                    ? 'Assigned production tasks will appear here once a manager assigns work.'
                    : 'Open a production plan to assign work to artisans.'}
                </p>
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-slate-100">
                {assignments.map((asg) => (
                  <div key={asg._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111827]">
                          {asg.production?.product?.name || '—'}
                        </p>
                        <p className="text-xs text-[#6B7280]">
                          {asg.production?.planNumber || '—'}
                          {!isArtisan && asg.artisan?.name ? ` • ${asg.artisan.name}` : ''}
                        </p>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          ASSIGNMENT_BADGE[asg.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {asg.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <p className="text-[#6B7280]">Completed</p>
                        <p className="font-semibold text-[#111827]">
                          {asg.completedQuantity} / {asg.assignedQuantity}{' '}
                          {asg.production?.product?.unit || ''}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#6B7280]">Rate / Unit</p>
                        <p className="font-semibold text-[#111827]">
                          {formatCurrency(asg.ratePerUnit)}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={() => {
                        setProgressTarget(asg);
                        setProgressValue(String(asg.completedQuantity));
                        setProgressError('');
                      }}
                    >
                      Update Progress
                    </Button>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-6 py-3">Plan #</th>
                      <th className="px-6 py-3">Product</th>
                      {!isArtisan && <th className="px-6 py-3">Artisan</th>}
                      <th className="px-6 py-3">Progress</th>
                      <th className="px-6 py-3">Rate / Unit</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {assignments.map((asg) => (
                      <tr key={asg._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5 font-semibold text-[#111827]">
                          {asg.production?.planNumber || '—'}
                        </td>
                        <td className="px-6 py-3.5 text-[#111827]">
                          {asg.production?.product?.name || '—'}
                        </td>
                        {!isArtisan && (
                          <td className="px-6 py-3.5 text-[#6B7280]">
                            {asg.artisan?.name || '—'}
                          </td>
                        )}
                        <td className="px-6 py-3.5 font-medium text-[#111827]">
                          {asg.completedQuantity} / {asg.assignedQuantity}{' '}
                          {asg.production?.product?.unit || ''}
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280]">
                          {formatCurrency(asg.ratePerUnit)}
                        </td>
                        <td className="px-6 py-3.5">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              ASSIGNMENT_BADGE[asg.status] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {asg.status}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setProgressTarget(asg);
                              setProgressValue(String(asg.completedQuantity));
                              setProgressError('');
                            }}
                          >
                            Update Progress
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Production Plan"
        subtitle="Select a confirmed order and product to calculate material requirements."
        size="lg"
      >
        <form onSubmit={handleCreatePlan} className="space-y-4">
          {createError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Confirmed Order *
              </label>
              <select
                required
                value={planForm.order}
                onChange={(e) => {
                  const ord = confirmedOrders.find((o) => o._id === e.target.value);
                  const firstItem = ord?.items?.[0];
                  setPlanForm((prev) => ({
                    ...prev,
                    order: e.target.value,
                    product: firstItem ? String(firstItem.product) : '',
                    plannedQuantity: firstItem ? String(firstItem.quantity) : '',
                  }));
                }}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">Select confirmed order...</option>
                {confirmedOrders.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.orderNumber} — {o.customer?.name} ({o.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">Product *</label>
              <select
                required
                value={planForm.product}
                onChange={(e) => {
                  const item = selectedOrder?.items?.find(
                    (i) => String(i.product) === e.target.value
                  );
                  setPlanForm((prev) => ({
                    ...prev,
                    product: e.target.value,
                    plannedQuantity: item ? String(item.quantity) : prev.plannedQuantity,
                  }));
                }}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">Select product...</option>
                {(selectedOrder?.items || []).map((item) => (
                  <option key={item.product} value={item.product}>
                    {item.productName} (Ordered: {item.quantity} {item.unit})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Planned Quantity *
              </label>
              <input
                type="number"
                min="1"
                required
                value={planForm.plannedQuantity}
                onChange={(e) => setPlanForm({ ...planForm, plannedQuantity: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">Start Date *</label>
              <input
                type="date"
                required
                value={planForm.startDate}
                onChange={(e) => setPlanForm({ ...planForm, startDate: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Expected End Date *
              </label>
              <input
                type="date"
                required
                value={planForm.expectedEndDate}
                onChange={(e) => setPlanForm({ ...planForm, expectedEndDate: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          {previewRequirements.length > 0 && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Material Recipe Calculation
              </p>
              <div className="space-y-1.5 text-xs">
                {previewRequirements.map((req, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span className="font-medium text-[#111827]">{req.name}</span>
                    <span>
                      Required:{' '}
                      <strong>
                        {req.required} {req.unit}
                      </strong>{' '}
                      • In stock: {req.available} {req.unit}{' '}
                      {req.shortage > 0 ? (
                        <span className="text-[#F59E0B] font-semibold">
                          (Short {req.shortage} {req.unit})
                        </span>
                      ) : (
                        <span className="text-[#22C55E] font-semibold">(Available)</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create Plan
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={`Production Plan — ${detailData?.production?.planNumber || ''}`}
        size="xl"
      >
        {detailLoading ? (
          <Loader label="Loading production workflow..." />
        ) : (
          detailData?.production && (
            <div className="space-y-6">
              {detailError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
                  {detailError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm">
                <div>
                  <p className="text-xs text-[#6B7280]">Product</p>
                  <p className="font-semibold text-[#111827]">
                    {detailData.production.product?.name}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Order</p>
                  <p className="font-semibold text-[#111827]">
                    {detailData.production.order?.orderNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Progress</p>
                  <p className="font-semibold text-[#111827]">
                    {detailData.production.completedQuantity} /{' '}
                    {detailData.production.plannedQuantity} {detailData.production.product?.unit}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Materials Consumed</p>
                  <p className="font-semibold text-[#111827]">
                    {detailData.production.materialsConsumed ? 'Yes (Deducted)' : 'Not yet'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#111827]">
                  Material Requirements & Shortages
                </h3>
                {!detailData.materialAnalysis?.items?.length ? (
                  <p className="text-xs text-[#6B7280]">
                    No material recipe configured for this product.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2.5">Raw Material</th>
                          <th className="px-4 py-2.5">Required</th>
                          <th className="px-4 py-2.5">Current Stock</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailData.materialAnalysis.items.map((item, i) => (
                          <tr key={i}>
                            <td className="px-4 py-2.5 font-medium text-[#111827]">
                              {item.materialName}
                            </td>
                            <td className="px-4 py-2.5">
                              {item.requiredQuantity} {item.unit}
                            </td>
                            <td className="px-4 py-2.5">
                              {item.availableStock} {item.unit}
                            </td>
                            <td className="px-4 py-2.5">
                              {detailData.production.materialsConsumed ? (
                                <span className="inline-flex items-center gap-1 text-[#22C55E] font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Consumed
                                </span>
                              ) : item.isSufficient ? (
                                <span className="inline-flex items-center gap-1 text-[#22C55E] font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Sufficient
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[#F59E0B] font-medium">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  Short by {item.shortageQuantity} {item.unit}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <form
                onSubmit={handleStatusUpdate}
                className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
              >
                <h3 className="text-sm font-semibold text-[#111827]">Update Workflow Status</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={nextPlanStatus}
                    onChange={(e) => setNextPlanStatus(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  >
                    {PRODUCTION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Optional transition note..."
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[#6B7280]">
                    Moving to &ldquo;In Progress&rdquo; deducts required raw materials once.
                  </p>
                  <Button type="submit" size="sm" loading={updatingPlanStatus}>
                    Update Status
                  </Button>
                </div>
              </form>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#111827]">
                    Artisan Assignments ({unassignedInDetail} unassigned)
                  </h3>
                </div>

                {detailData.assignments?.length > 0 && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2.5">Artisan</th>
                          <th className="px-4 py-2.5">Completed / Assigned</th>
                          <th className="px-4 py-2.5">Rate</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detailData.assignments.map((asg) => (
                          <tr key={asg._id}>
                            <td className="px-4 py-2.5 font-medium text-[#111827]">
                              {asg.artisan?.name}
                            </td>
                            <td className="px-4 py-2.5">
                              {asg.completedQuantity} / {asg.assignedQuantity}
                            </td>
                            <td className="px-4 py-2.5">{formatCurrency(asg.ratePerUnit)}</td>
                            <td className="px-4 py-2.5">{asg.status}</td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setProgressTarget(asg);
                                  setProgressValue(String(asg.completedQuantity));
                                  setProgressError('');
                                }}
                                className="text-[#2563EB] font-medium hover:underline cursor-pointer"
                              >
                                Update Progress
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {unassignedInDetail > 0 && (
                  <form
                    onSubmit={handleAssignArtisan}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <select
                      required
                      value={assignForm.artisan}
                      onChange={(e) => setAssignForm({ ...assignForm, artisan: e.target.value })}
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    >
                      <option value="">Select artisan...</option>
                      {artisans
                        .filter((a) => a.isActive)
                        .map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      max={unassignedInDetail}
                      required
                      placeholder={`Qty (max ${unassignedInDetail})`}
                      value={assignForm.assignedQuantity}
                      onChange={(e) =>
                        setAssignForm({ ...assignForm, assignedQuantity: e.target.value })
                      }
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      required
                      placeholder="Rate / unit (₹)"
                      value={assignForm.ratePerUnit}
                      onChange={(e) =>
                        setAssignForm({ ...assignForm, ratePerUnit: e.target.value })
                      }
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                    <Button type="submit" size="sm" loading={assigning}>
                      <UserPlus className="w-3.5 h-3.5" />
                      Assign
                    </Button>
                  </form>
                )}
              </div>

              {detailData.production.history?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#111827] flex items-center gap-1.5">
                    <History className="w-4 h-4 text-[#2563EB]" />
                    Production History
                  </h3>
                  <div className="space-y-1.5 text-xs text-[#6B7280]">
                    {detailData.production.history.map((h, i) => (
                      <div key={i} className="flex items-center justify-between py-1 border-b border-slate-100">
                        <span>
                          <strong className="text-[#111827]">{h.status}</strong> — {h.note}
                        </span>
                        <span>{formatDate(h.updatedAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </Modal>

      <Modal
        isOpen={Boolean(progressTarget)}
        onClose={() => setProgressTarget(null)}
        title="Update Work Progress"
        subtitle={`Assigned: ${progressTarget?.assignedQuantity ?? 0} units`}
        size="sm"
      >
        <form onSubmit={handleUpdateProgress} className="space-y-4">
          {progressError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {progressError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#111827]">
              Completed Quantity (max {progressTarget?.assignedQuantity ?? 0}) *
            </label>
            <input
              type="number"
              min="0"
              max={progressTarget?.assignedQuantity ?? 0}
              required
              value={progressValue}
              onChange={(e) => setProgressValue(e.target.value)}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setProgressTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingProgress}>
              Save Progress
            </Button>
          </div>
        </form>
      </Modal>
    </MainLayout>
  );
}
