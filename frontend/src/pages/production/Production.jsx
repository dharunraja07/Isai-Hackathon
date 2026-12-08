import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Eye,
  Factory,
  History,
  Mic,
  MicOff,
  Plus,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';
import {
  KOTTRAVAI_ARTISAN_FALLBACK,
  getArtisanPhoto,
  getProductImage,
  handleImageError,
} from '../../utils/productImages';

const PRODUCTION_STATUSES = [
  'Planned',
  'Materials Pending',
  'Ready',
  'In Progress',
  'Quality Check',
  'Completed',
  'Cancelled',
];

const WORKFLOW_STAGES = [
  'Order Confirmation',
  'Material Preparation',
  'Artisan Assignment',
  'Production',
  'Quality Inspection',
  'Packaging',
  'Dispatch',
];

const PLAN_BADGE = {
  Planned: 'bg-[#F0E9DC] text-[#78716C]',
  'Materials Pending': 'bg-[#D97706]/15 text-[#D97706]',
  Ready: 'bg-[#8B4513]/15 text-[#8B4513]',
  'In Progress': 'bg-[#8B4513]/20 text-[#8B4513]',
  'Quality Check': 'bg-[#52796F]/15 text-[#52796F]',
  Completed: 'bg-[#52796F] text-white',
  Cancelled: 'bg-[#DC2626]/15 text-[#DC2626]',
};

const ASSIGNMENT_BADGE = {
  Assigned: 'bg-[#F0E9DC] text-[#78716C]',
  'In Progress': 'bg-[#8B4513]/15 text-[#8B4513]',
  Completed: 'bg-[#52796F]/15 text-[#52796F]',
};

function getStageIndex(plan, assignmentCount = 0) {
  const orderStatus = plan?.order?.status || '';
  if (['Shipped', 'Delivered'].includes(orderStatus)) return 6;
  if (['Ready for Dispatch', 'Completed'].includes(orderStatus)) return 5;
  switch (plan?.status) {
    case 'Completed':
      return 5;
    case 'Quality Check':
      return 4;
    case 'In Progress':
      return 3;
    case 'Ready':
      return assignmentCount > 0 ? 2 : 1;
    case 'Materials Pending':
      return 1;
    default:
      return 0;
  }
}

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
  const { t } = useTranslation();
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
    ratePerUnit: '65',
    notes: '',
  });
  const [assigning, setAssigning] = useState(false);

  const [progressTarget, setProgressTarget] = useState(null);
  const [progressValue, setProgressValue] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressError, setProgressError] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [voiceUpdatePending, setVoiceUpdatePending] = useState(false);
  const recognitionRef = useRef(null);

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
      api.get('/artisans', { params: { limit: 100 } }),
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
            : `Created plan ${res.data.data.production.planNumber} — Ready for artisan allocation.`,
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
      setAssignForm({ artisan: '', assignedQuantity: '', ratePerUnit: '65', notes: '' });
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
    if (voiceUpdatePending && !window.confirm(t('Confirm this voice-entered quantity before saving?'))) {
      return;
    }
    setProgressError('');
    setSavingProgress(true);
    try {
      await api.patch(`/assignments/${progressTarget._id}/progress`, {
        completedQuantity: Number(progressValue),
      });
      setFeedback({ type: 'success', text: 'Work progress updated.' });
      setProgressTarget(null);
      setVoiceUpdatePending(false);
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

  function openProgressUpdate(assignment) {
    setProgressTarget(assignment);
    setProgressValue(String(assignment.completedQuantity ?? 0));
    setProgressError('');
    setVoiceError('');
    setVoiceTranscript('');
    setVoiceUpdatePending(false);
  }

  function closeProgressUpdate() {
    recognitionRef.current?.stop();
    setVoiceListening(false);
    setProgressTarget(null);
    setVoiceUpdatePending(false);
    setVoiceTranscript('');
    setVoiceError('');
  }

  function startTamilVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceError(t('Tamil voice input is not supported in this browser.'));
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'ta-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;
    setVoiceError('');
    setVoiceTranscript('');

    recognition.onstart = () => setVoiceListening(true);
    recognition.onend = () => setVoiceListening(false);
    recognition.onerror = () => {
      setVoiceError(t('Tamil voice recognition failed. Please try again or enter the quantity manually.'));
      setVoiceListening(false);
    };
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim();
      setVoiceTranscript(transcript);
      const tamilDigits = '௦௧௨௩௪௫௬௭௮௯';
      const digitValue = transcript
        .replace(/[௦-௯]/g, (digit) => String(tamilDigits.indexOf(digit)))
        .match(/\d+/)?.[0];
      const tamilNumbers = [
        ['நூறு', 100], ['தொண்ணூறு', 90], ['எண்பது', 80], ['எழுபது', 70],
        ['அறுபது', 60], ['ஐம்பது', 50], ['நாற்பது', 40], ['முப்பது', 30],
        ['இருபது', 20], ['பத்தொன்பது', 19], ['பதினெட்டு', 18], ['பதினேழு', 17],
        ['பதினாறு', 16], ['பதினைந்து', 15], ['பதினான்கு', 14], ['பதின்மூன்று', 13],
        ['பன்னிரண்டு', 12], ['பதினொன்று', 11], ['பத்து', 10], ['ஒன்பது', 9],
        ['எட்டு', 8], ['ஏழு', 7], ['ஆறு', 6], ['ஐந்து', 5], ['நான்கு', 4],
        ['மூன்று', 3], ['இரண்டு', 2], ['ஒன்று', 1], ['பூஜ்ஜியம்', 0],
      ];
      const spokenNumber = tamilNumbers.find(([word]) => transcript.includes(word))?.[1];
      const quantity = digitValue ?? spokenNumber;

      if (quantity === undefined) {
        setVoiceError(t('Could not detect a completed quantity. Please say a number or enter it manually.'));
        return;
      }

      setProgressValue(String(quantity));
      setVoiceUpdatePending(true);
    };

    recognition.start();
  }

  const totalAssignedInDetail = (detailData?.assignments || []).reduce(
    (sum, a) => sum + a.assignedQuantity,
    0
  );
  const unassignedInDetail = detailData?.production
    ? Math.max(0, detailData.production.plannedQuantity - totalAssignedInDetail)
    : 0;

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  const activeStageIdx = detailData?.production
    ? getStageIndex(detailData.production, (detailData.assignments || []).length)
    : 0;

  return (
    <MainLayout title={isArtisan ? 'My Work Assignments' : 'Production Planning'}>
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

        {!isArtisan && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-2xl border border-[#E3D8C8] bg-[#F0E9DC] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('plans')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'plans'
                    ? 'bg-[#8B4513] text-white shadow-sm'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                <Factory className="w-3.5 h-3.5" />
                Production Plans
              </button>
              <button
                type="button"
                onClick={() => {
                  setAsgLoading(true);
                  setActiveTab('assignments');
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'assignments'
                    ? 'bg-[#8B4513] text-white shadow-sm'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                Artisan Allocation
              </button>
            </div>

            {activeTab === 'plans' && (
              <Button
                onClick={() => {
                  setPlanForm(createEmptyPlanForm());
                  setCreateError('');
                  setCreateOpen(true);
                }}
                className="w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                New Production Plan
              </Button>
            )}
          </div>
        )}

        {!isArtisan && activeTab === 'plans' ? (
          <>
            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
              <SearchBar
                value={search}
                onChange={(val) => {
                  setLoading(true);
                  setSearch(val);
                  setPage(1);
                }}
                placeholder="Search by plan #, order #, or Kottravai product..."
                className="sm:w-80"
              />
              <select
                value={statusFilter}
                onChange={(e) => {
                  setLoading(true);
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
              >
                <option value="">All Production Stages</option>
                {PRODUCTION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
              {loading ? (
                <Loader label="Loading craft production plans..." />
              ) : error ? (
                <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
                  <AlertCircle className="w-4 h-4" />
                  <span>{error}</span>
                </div>
              ) : productions.length === 0 ? (
                <div className="p-12 text-center">
                  <Factory className="w-10 h-10 text-[#D4A373] mx-auto" />
                  <p className="mt-3 text-sm font-semibold text-[#292524]">
                    No production plans scheduled
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
                  {productions.map((plan) => {
                    const pct = Math.min(
                      100,
                      Math.round(((plan.completedQuantity || 0) / (plan.plannedQuantity || 1)) * 100)
                    );
                    const stageIdx = getStageIndex(plan, 1);
                    return (
                      <div
                        key={plan._id}
                        className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm hover:border-[#D4A373] transition-colors space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={getProductImage(plan.product)}
                              alt={plan.product?.name || 'Kottravai Product'}
                              onError={handleImageError()}
                              className="w-14 h-14 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#8B4513]">
                                {plan.planNumber} • {plan.order?.orderNumber || 'Order'}
                              </p>
                              <h3 className="text-sm font-bold text-[#292524] truncate">
                                {plan.product?.name || 'Handcrafted Product'}
                              </h3>
                              <p className="text-xs text-[#78716C]">
                                Deadline: {formatDate(plan.expectedEndDate)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                              PLAN_BADGE[plan.status] || 'bg-[#F0E9DC] text-[#78716C]'
                            }`}
                          >
                            {plan.status}
                          </span>
                        </div>

                        {/* Progress Bar */}
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-[#78716C]">
                              Completed: {plan.completedQuantity} / {plan.plannedQuantity} units
                            </span>
                            <span className="font-bold text-[#292524]">{pct}%</span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-[#F0E9DC] overflow-hidden border border-[#E3D8C8]">
                            <div
                              className="h-full bg-[#52796F] rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {/* 7-Stage Craft Workflow Strip */}
                        <div className="pt-1">
                          <p className="text-[11px] font-semibold text-[#78716C] mb-1.5">
                            Stage: {WORKFLOW_STAGES[stageIdx]}
                          </p>
                          <div className="grid grid-cols-7 gap-1">
                            {WORKFLOW_STAGES.map((stage, sIdx) => (
                              <div
                                key={stage}
                                title={stage}
                                className={`h-1.5 rounded-full ${
                                  sIdx <= stageIdx ? 'bg-[#8B4513]' : 'bg-[#E3D8C8]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-[#E3D8C8]">
                          <span className="text-xs text-[#78716C]">
                            Started {formatDate(plan.startDate)}
                          </span>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openPlanDetails(plan._id)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Workflow & Assign
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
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
          </>
        ) : (
          /* Artisan Assignments Tab (also default view for Artisan login) */
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
            {asgLoading ? (
              <Loader label="Loading artisan craft assignments..." />
            ) : assignments.length === 0 ? (
              <div className="p-12 text-center">
                <ClipboardList className="w-10 h-10 text-[#D4A373] mx-auto" />
                <p className="mt-3 text-sm font-semibold text-[#292524]">No work assignments yet</p>
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-[#E3D8C8]">
                  {assignments.map((asg) => {
                    const pct = Math.min(
                      100,
                      Math.round(((asg.completedQuantity || 0) / (asg.assignedQuantity || 1)) * 100)
                    );
                    return (
                      <div key={asg._id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={getArtisanPhoto(asg.artisan)}
                              alt={asg.artisan?.name || 'Artisan'}
                              onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                              className="w-10 h-10 rounded-full object-cover border border-[#D4A373] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[#292524] truncate">
                                {asg.artisan?.name || 'Artisan'}
                              </p>
                              <p className="text-xs text-[#78716C] truncate">
                                {asg.production?.planNumber} · {asg.production?.product?.name || 'Craft Batch'}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                              ASSIGNMENT_BADGE[asg.status] || 'bg-[#F0E9DC] text-[#78716C]'
                            }`}
                          >
                            {asg.status}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-[#78716C]">
                              Completed: {asg.completedQuantity}/{asg.assignedQuantity} units
                            </span>
                            <span className="font-bold text-[#292524]">{pct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-[#F0E9DC] overflow-hidden">
                            <div
                              className="h-full bg-[#52796F] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="text-xs">
                            <span className="font-semibold text-[#8B4513]">
                              {formatCurrency((asg.completedQuantity || 0) * (asg.ratePerUnit || 0))}
                            </span>
                            <span className="text-[#78716C]">
                              {' '}({formatCurrency(asg.ratePerUnit)}/unit)
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={asg.production?.status !== 'In Progress'}
                            title={
                              asg.production?.status !== 'In Progress'
                                ? `Updates allowed only when plan is In Progress (currently ${asg.production?.status || 'Unknown'})`
                                : 'Update completed units'
                            }
                            onClick={() => {
                              openProgressUpdate(asg);
                            }}
                          >
                            Update Units
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                      <tr>
                        <th className="px-4 py-3">Artisan</th>
                        <th className="px-4 py-3">Plan & Product</th>
                        <th className="px-4 py-3">Progress</th>
                        <th className="px-4 py-3">Rate / Earned</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3D8C8]">
                      {assignments.map((asg) => {
                        const pct = Math.min(
                          100,
                          Math.round(((asg.completedQuantity || 0) / (asg.assignedQuantity || 1)) * 100)
                        );
                        return (
                          <tr key={asg._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={getArtisanPhoto(asg.artisan)}
                                  alt={asg.artisan?.name || 'Artisan'}
                                  onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                                  className="w-9 h-9 rounded-full object-cover border border-[#D4A373] shrink-0"
                                />
                                <div>
                                  <p className="font-semibold text-[#292524]">
                                    {asg.artisan?.name || 'Artisan'}
                                  </p>
                                  <p className="text-xs text-[#78716C]">
                                    {asg.artisan?.artisanCode || 'Demo Profile'}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={getProductImage(asg.production?.product)}
                                  alt={asg.production?.product?.name || 'Product'}
                                  onError={handleImageError()}
                                  className="w-9 h-9 rounded-lg object-cover border border-[#E3D8C8] shrink-0"
                                />
                                <div>
                                  <p className="font-medium text-[#292524]">
                                    {asg.production?.product?.name || 'Craft Batch'}
                                  </p>
                                  <p className="text-xs text-[#78716C]">
                                    {asg.production?.planNumber}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="w-32 space-y-1">
                                <div className="flex justify-between text-xs">
                                  <span className="font-medium text-[#292524]">
                                    {asg.completedQuantity}/{asg.assignedQuantity}
                                  </span>
                                  <span className="text-[#78716C]">{pct}%</span>
                                </div>
                                <div className="h-2 rounded-full bg-[#F0E9DC] overflow-hidden">
                                  <div
                                    className="h-full bg-[#52796F] rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <p className="font-semibold text-[#292524]">
                                {formatCurrency((asg.completedQuantity || 0) * (asg.ratePerUnit || 0))}
                              </p>
                              <p className="text-[#78716C]">
                                {formatCurrency(asg.ratePerUnit)} / unit
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  ASSIGNMENT_BADGE[asg.status] || 'bg-[#F0E9DC] text-[#78716C]'
                                }`}
                              >
                                {asg.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={asg.production?.status !== 'In Progress'}
                                title={
                                  asg.production?.status !== 'In Progress'
                                    ? `Updates allowed only when plan is In Progress (currently ${asg.production?.status || 'Unknown'})`
                                    : 'Update completed units'
                                }
                                onClick={() => {
                                  openProgressUpdate(asg);
                                }}
                              >
                                Update Units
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
          </div>
        )}
      </div>

      {/* Create Production Plan Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule Kottravai Production Plan"
        size="lg"
      >
        <form onSubmit={handleCreatePlan} className="space-y-4">
          {createError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {createError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Confirmed Customer Order
              </label>
              <select
                required
                value={planForm.order}
                onChange={(e) => {
                  const ord = confirmedOrders.find((o) => o._id === e.target.value);
                  const firstItem = ord?.items?.[0];
                  setPlanForm({
                    ...planForm,
                    order: e.target.value,
                    product: firstItem ? firstItem.product?._id || firstItem.product : '',
                    plannedQuantity: firstItem ? String(firstItem.quantity) : '',
                  });
                }}
                className={inputClass}
              >
                <option value="">Select order...</option>
                {confirmedOrders.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.orderNumber} — {o.customer?.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Kottravai Product
              </label>
              <select
                required
                value={planForm.product}
                onChange={(e) => {
                  const item = selectedOrder?.items?.find(
                    (i) => (i.product?._id || i.product) === e.target.value
                  );
                  setPlanForm({
                    ...planForm,
                    product: e.target.value,
                    plannedQuantity: item ? String(item.quantity) : planForm.plannedQuantity,
                  });
                }}
                className={inputClass}
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Target Quantity
              </label>
              <input
                type="number"
                min="1"
                required
                value={planForm.plannedQuantity}
                onChange={(e) => setPlanForm({ ...planForm, plannedQuantity: e.target.value })}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-[#78716C] mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={planForm.startDate}
                  onChange={(e) => setPlanForm({ ...planForm, startDate: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#78716C] mb-1">Deadline</label>
                <input
                  type="date"
                  required
                  value={planForm.expectedEndDate}
                  onChange={(e) => setPlanForm({ ...planForm, expectedEndDate: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {previewRequirements.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8] space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                Material Readiness Preview
              </p>
              <div className="space-y-1.5 text-xs">
                {previewRequirements.map((req, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="text-[#292524] font-medium">{req.name}</span>
                    {req.shortage > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[#DC2626] font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Need {req.required} {req.unit} (Short {req.shortage})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#52796F] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {req.required} {req.unit} ready ({req.available} avail)
                      </span>
                    )}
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
              Create Production Plan
            </Button>
          </div>
        </form>
      </Modal>

      {/* Plan Details, 7-Stage Workflow Timeline & Artisan Assignment Modal */}
      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={
          detailData?.production
            ? `Batch ${detailData.production.planNumber} — Workflow & Artisans`
            : 'Production Plan Details'
        }
        size="xl"
      >
        {detailLoading ? (
          <Loader label="Loading workflow details..." />
        ) : detailData?.production ? (
          <div className="space-y-5">
            {detailError && (
              <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
                {detailError}
              </div>
            )}

            {/* Header Summary with Product Photo */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8]">
              <div className="flex items-center gap-3.5">
                <img
                  src={getProductImage(detailData.production.product)}
                  alt={detailData.production.product?.name}
                  onError={handleImageError()}
                  className="w-16 h-16 rounded-2xl object-cover border border-[#E3D8C8] shrink-0"
                />
                <div>
                  <p className="text-xs font-semibold text-[#8B4513]">
                    {detailData.production.order?.orderNumber} ·{' '}
                    {detailData.production.order?.customer?.name || 'Customer'}
                  </p>
                  <h4 className="text-base font-bold text-[#292524]">
                    {detailData.production.product?.name}
                  </h4>
                  <p className="text-xs text-[#78716C]">
                    Target: {detailData.production.plannedQuantity} • Completed:{' '}
                    {detailData.production.completedQuantity} • Unassigned: {unassignedInDetail}
                  </p>
                </div>
              </div>
              <span
                className={`self-start px-3 py-1 rounded-full text-xs font-semibold ${
                  PLAN_BADGE[detailData.production.status] || 'bg-[#F0E9DC] text-[#78716C]'
                }`}
              >
                {detailData.production.status}
              </span>
            </div>

            {/* 7-Stage Craft Workflow Timeline */}
            <div className="p-4 rounded-2xl bg-[#FFFCF5] border border-[#E3D8C8]">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-3">
                7-Stage Kottravai Craft Workflow
              </h5>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {WORKFLOW_STAGES.map((stage, idx) => {
                  const done = idx < activeStageIdx;
                  const current = idx === activeStageIdx;
                  return (
                    <div
                      key={stage}
                      className={`p-2.5 rounded-xl border text-center transition ${
                        current
                          ? 'bg-[#8B4513] text-white border-[#8B4513]'
                          : done
                          ? 'bg-[#52796F]/15 text-[#52796F] border-[#52796F]/30'
                          : 'bg-[#F0E9DC]/50 text-[#78716C] border-[#E3D8C8]'
                      }`}
                    >
                      <p className="text-[10px] font-bold">Step {idx + 1}</p>
                      <p className="mt-0.5 text-[11px] font-semibold leading-tight">{stage}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Update Stage + Assign Artisan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={handleStatusUpdate}
                className="p-4 rounded-2xl bg-[#FFFCF5] border border-[#E3D8C8] space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                  Advance Production Stage
                </p>
                <select
                  value={nextPlanStatus}
                  onChange={(e) => setNextPlanStatus(e.target.value)}
                  className={inputClass}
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
                  placeholder="Optional stage note..."
                  className={inputClass}
                />
                <Button type="submit" loading={updatingPlanStatus} size="sm">
                  Update Stage
                </Button>
              </form>

              <form
                onSubmit={handleAssignArtisan}
                className="p-4 rounded-2xl bg-[#FFFCF5] border border-[#E3D8C8] space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78716C] flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-[#8B4513]" />
                  Allocate Artisan ({unassignedInDetail} left)
                </p>
                <select
                  required
                  value={assignForm.artisan}
                  onChange={(e) => setAssignForm({ ...assignForm, artisan: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Select artisan...</option>
                  {artisans.map((art) => (
                    <option key={art._id} value={art._id}>
                      {art.name} ({art.skills?.[0] || 'Craft'})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="Qty"
                    value={assignForm.assignedQuantity}
                    onChange={(e) =>
                      setAssignForm({ ...assignForm, assignedQuantity: e.target.value })
                    }
                    className={inputClass}
                  />
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="Rate ₹/unit"
                    value={assignForm.ratePerUnit}
                    onChange={(e) => setAssignForm({ ...assignForm, ratePerUnit: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <Button type="submit" loading={assigning} size="sm">
                  Assign Artisan
                </Button>
              </form>
            </div>

            {/* Assigned Artisans + Stage History */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[#FFFCF5] border border-[#E3D8C8] space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                  Allocated Artisans
                </p>
                {(detailData.assignments || []).length === 0 ? (
                  <p className="text-xs text-[#78716C]">No artisans assigned yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detailData.assignments.map((asg) => (
                      <div
                        key={asg._id}
                        className="p-2.5 rounded-xl bg-[#F0E9DC]/60 border border-[#E3D8C8] flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={getArtisanPhoto(asg.artisan)}
                            alt={asg.artisan?.name}
                            onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                            className="w-8 h-8 rounded-full object-cover border border-[#D4A373]"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#292524] truncate">
                              {asg.artisan?.name}
                            </p>
                            <p className="text-[#78716C]">
                              {asg.completedQuantity}/{asg.assignedQuantity} units ·{' '}
                              {formatCurrency(asg.ratePerUnit)}/unit
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            openProgressUpdate(asg);
                          }}
                        >
                          Log
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-[#FFFCF5] border border-[#E3D8C8] space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78716C] flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Stage Audit Log
                </p>
                {(detailData.production.history || []).length === 0 ? (
                  <p className="text-xs text-[#78716C]">No stage logs yet.</p>
                ) : (
                  <div className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
                    {detailData.production.history.map((h, i) => (
                      <div key={i} className="p-2 rounded-xl bg-[#F0E9DC]/50 border border-[#E3D8C8]">
                        <span className="font-semibold text-[#8B4513]">{h.status}</span>
                        {h.note && <span className="text-[#292524]"> — {h.note}</span>}
                        <p className="text-[11px] text-[#78716C]">{formatDate(h.updatedAt)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Update Completed Units Modal */}
      <Modal
        isOpen={Boolean(progressTarget)}
        onClose={closeProgressUpdate}
        title="Log Completed Craft Units"
        size="sm"
      >
        <form onSubmit={handleUpdateProgress} className="space-y-4">
          {progressError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {progressError}
            </div>
          )}
          <div className="p-3 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] text-xs text-[#292524]">
            Assigned Units: <strong>{progressTarget?.assignedQuantity}</strong>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">
              Total Completed Units
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                max={progressTarget?.assignedQuantity}
                required
                value={progressValue}
                onChange={(e) => {
                  setProgressValue(e.target.value);
                  setVoiceUpdatePending(false);
                }}
                className={inputClass}
              />
              <button
                type="button"
                onClick={voiceListening ? () => recognitionRef.current?.stop() : startTamilVoiceInput}
                className="shrink-0 p-2.5 rounded-xl border border-[#E3D8C8] bg-white text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                aria-label={voiceListening ? 'Stop voice input' : 'Start Tamil voice input'}
                title={voiceListening ? 'Stop voice input' : 'Start Tamil voice input'}
              >
                {voiceListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            </div>
            {voiceListening && (
              <p className="mt-2 text-xs text-[#8B4513]" role="status">
                Listening for Tamil voice input...
              </p>
            )}
            {voiceTranscript && (
              <p className="mt-2 text-xs text-[#78716C]">
                Recognized speech: <span className="text-[#292524]">{voiceTranscript}</span>
              </p>
            )}
            {voiceError && <p className="mt-2 text-xs text-[#DC2626]">{voiceError}</p>}
            {voiceUpdatePending && (
              <p className="mt-2 text-xs font-medium text-[#8B4513]">
                {t('Confirm this voice-entered quantity before saving?')}
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeProgressUpdate}>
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
