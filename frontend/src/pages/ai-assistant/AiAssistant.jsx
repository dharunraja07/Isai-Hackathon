import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  Bot,
  Boxes,
  CheckCircle2,
  Clock,
  Send,
  Sparkles,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { getProductImage, handleImageError } from '../../utils/productImages';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const ADMIN_PROMPTS = [
  'Which materials are running low?',
  'How many orders are delayed?',
  'Which production plans are incomplete?',
  'How much payment is pending?',
  'Which artisans have the highest completed production?',
  'What is the total monthly sales amount?',
];

const ARTISAN_PROMPTS = [
  'What work assignments do I have?',
  'How much payment is pending for me?',
];

const RISK_BADGE = {
  Critical: 'bg-[#DC2626]/15 text-[#DC2626]',
  Warning: 'bg-[#D97706]/15 text-[#D97706]',
  Healthy: 'bg-[#52796F]/15 text-[#52796F]',
};

export default function AiAssistant() {
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const [activeTab, setActiveTab] = useState('chat');

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: isArtisan
        ? 'Namaste! Ask me about your assigned Kottravai craft batches, attendance, or pending wage payouts.'
        : 'Namaste! Ask Kottravai AI about low-stock coconut shells/wax, delayed orders, production completion predictions, or artisan output.',
      source: 'system',
    },
  ]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);

  const [invForecast, setInvForecast] = useState(null);
  const [invLoading, setInvLoading] = useState(false);
  const [invError, setInvError] = useState('');

  const [demForecast, setDemForecast] = useState(null);
  const [demLoading, setDemLoading] = useState(false);
  const [demError, setDemError] = useState('');

  const [delayPlans, setDelayPlans] = useState([]);
  const [delayLoading, setDelayLoading] = useState(false);
  const [referenceNow] = useState(() => Date.now());

  const [productions, setProductions] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [recData, setRecData] = useState(null);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [assignRate, setAssignRate] = useState('65');
  const [approvingId, setApprovingId] = useState('');
  const [approveFeedback, setApproveFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (isArtisan || activeTab !== 'inventory' || invForecast) return;
    let ignore = false;
    api
      .get('/ai/inventory-forecast')
      .then((res) => {
        if (!ignore) setInvForecast(res.data?.data || null);
      })
      .catch((err) => {
        if (!ignore) setInvError(err.response?.data?.message || 'Failed to load forecast.');
      })
      .finally(() => {
        if (!ignore) setInvLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [isArtisan, activeTab, invForecast]);

  useEffect(() => {
    if (isArtisan || activeTab !== 'demand' || demForecast) return;
    let ignore = false;
    api
      .get('/ai/demand-forecast')
      .then((res) => {
        if (!ignore) setDemForecast(res.data?.data || null);
      })
      .catch((err) => {
        if (!ignore) setDemError(err.response?.data?.message || 'Failed to load demand forecast.');
      })
      .finally(() => {
        if (!ignore) setDemLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [isArtisan, activeTab, demForecast]);

  useEffect(() => {
    if (isArtisan || activeTab !== 'delays') return;
    let ignore = false;
    api
      .get('/productions', { params: { limit: 50 } })
      .then((res) => {
        if (!ignore) setDelayPlans(res.data?.data?.productions || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setDelayLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [isArtisan, activeTab]);

  useEffect(() => {
    if (isArtisan || activeTab !== 'recommendations') return;
    let ignore = false;
    api
      .get('/productions', { params: { limit: 50 } })
      .then((res) => {
        if (ignore) return;
        const list = res.data?.data?.productions || [];
        setProductions(list);
        if (!selectedPlanId && list.length > 0) {
          setSelectedPlanId(list[0]._id);
        }
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, [isArtisan, activeTab, selectedPlanId]);

  useEffect(() => {
    if (isArtisan || activeTab !== 'recommendations' || !selectedPlanId) return;
    let ignore = false;
    api
      .get('/ai/artisan-recommendations', { params: { productionId: selectedPlanId } })
      .then((res) => {
        if (!ignore) {
          setRecData(res.data?.data || null);
          setRecError('');
        }
      })
      .catch((err) => {
        if (!ignore) setRecError(err.response?.data?.message || 'Failed to load recommendations.');
      })
      .finally(() => {
        if (!ignore) setRecLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [isArtisan, activeTab, selectedPlanId]);

  async function sendQuestion(textToAsk) {
    const trimmed = textToAsk.trim();
    if (!trimmed || asking) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setAsking(true);

    try {
      const res = await api.post('/ai/chat', { question: trimmed });
      const data = res.data?.data;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data?.answer || 'No response received.',
          source: data?.source,
          note: data?.note,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err.response?.data?.message || 'Unable to process your question right now.',
          source: 'error',
        },
      ]);
    } finally {
      setAsking(false);
    }
  }

  async function handleApproveAssignment(rec) {
    if (!selectedPlanId) return;
    setApproveFeedback({ type: '', text: '' });
    setApprovingId(rec.artisan_id);
    try {
      await api.post('/assignments', {
        production: selectedPlanId,
        artisan: rec.artisan_id,
        assignedQuantity: rec.recommended_quantity,
        ratePerUnit: Number(assignRate || 0),
        notes: `Approved from AI recommendation (score ${rec.match_score})`,
      });
      setApproveFeedback({
        type: 'success',
        text: `Approved and assigned ${rec.recommended_quantity} units to ${rec.name}.`,
      });
      setRecLoading(true);
      const res = await api.get('/ai/artisan-recommendations', {
        params: { productionId: selectedPlanId },
      });
      setRecData(res.data?.data || null);
      setRecLoading(false);
    } catch (err) {
      setApproveFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Could not assign artisan.',
      });
    } finally {
      setApprovingId('');
    }
  }

  const promptChips = isArtisan ? ARTISAN_PROMPTS : ADMIN_PROMPTS;

  const demandChartData = demForecast
    ? {
        labels: [
          ...(demForecast.historical || []).map((h) => h.month),
          ...(demForecast.forecast || []).map((f) => `${f.month} (Est.)`),
        ],
        datasets: [
          {
            label: 'Historical Sales (₹)',
            data: [
              ...(demForecast.historical || []).map((h) => h.total_amount),
              ...(demForecast.forecast || []).map(() => null),
            ],
            backgroundColor: '#8B4513',
            borderRadius: 6,
          },
          {
            label: 'Forecast Sales (₹)',
            data: [
              ...(demForecast.historical || []).map(() => null),
              ...(demForecast.forecast || []).map((f) => f.predicted_amount),
            ],
            backgroundColor: '#D4A373',
            borderRadius: 6,
          },
        ],
      }
    : null;

  const inputClass =
    'px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <MainLayout title="AI Insights & Assistant">
      <div className="space-y-5">
        {!isArtisan && (
          <div className="w-full overflow-x-auto no-scrollbar">
            <div className="inline-flex min-w-max rounded-2xl border border-[#E3D8C8] bg-[#F0E9DC] p-1 gap-1">
              {[
                { id: 'chat', label: 'AI Assistant', icon: Bot },
                { id: 'inventory', label: 'Material Forecast', icon: Boxes },
                { id: 'demand', label: 'Demand Forecast', icon: TrendingUp },
                { id: 'delays', label: 'Delays & ETA', icon: Clock },
                { id: 'recommendations', label: 'Artisan Match', icon: UserCheck },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      if (tab.id === 'inventory' && !invForecast) setInvLoading(true);
                      if (tab.id === 'demand' && !demForecast) setDemLoading(true);
                      if (tab.id === 'delays' && delayPlans.length === 0) setDelayLoading(true);
                      if (tab.id === 'recommendations' && !recData) setRecLoading(true);
                      setActiveTab(tab.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-[#8B4513] text-white shadow-sm'
                        : 'text-[#78716C] hover:text-[#292524]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 1: Chat */}
        {activeTab === 'chat' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm flex flex-col h-[440px] sm:h-[520px]">
              <div className="px-5 py-4 border-b border-[#E3D8C8] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#8B4513]/10 text-[#8B4513] flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#292524]">Kottravai Intelligence</h2>
                    <p className="text-xs text-[#78716C]">
                      Real-time Q&A grounded on MongoDB & Python FastAPI
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#8B4513] text-white'
                          : 'bg-[#F0E9DC] text-[#292524] border border-[#E3D8C8]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                      {msg.note && (
                        <p className="mt-1 text-[11px] opacity-75">{msg.note}</p>
                      )}
                    </div>
                  </div>
                ))}
                {asking && (
                  <div className="text-xs text-[#78716C] italic">Analyzing cluster metrics...</div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendQuestion(question);
                }}
                className="p-3.5 border-t border-[#E3D8C8] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask about coconut shells, orders, wages, or delays..."
                  className="flex-1 px-3.5 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
                />
                <Button type="submit" loading={asking}>
                  <Send className="w-4 h-4" />
                  Ask
                </Button>
              </form>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-bold text-[#292524]">Suggested ERP Queries</h3>
              <p className="text-xs text-[#78716C]">
                Click any prompt to query live Kottravai demo records:
              </p>
              <div className="space-y-2">
                {promptChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => sendQuestion(chip)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] text-xs font-medium text-[#292524] hover:border-[#8B4513] hover:text-[#8B4513] transition cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Inventory Forecast */}
        {!isArtisan && activeTab === 'inventory' && (
          <div className="space-y-4">
            {invLoading ? (
              <Loader label="Running raw material consumption forecast..." />
            ) : invError ? (
              <div className="bg-[#FFFCF5] border border-[#DC2626]/30 rounded-2xl p-5 text-sm text-[#DC2626] flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                <span>{invError}</span>
              </div>
            ) : (
              <>
                {(() => {
                  const predictions = invForecast?.predictions || invForecast?.forecasts || [];
                  const criticalCount =
                    invForecast?.summary?.critical ??
                    predictions.filter((p) => p.risk_level === 'Critical').length;
                  const warningCount =
                    invForecast?.summary?.warning ??
                    predictions.filter((p) => p.risk_level === 'Warning').length;
                  const healthyCount =
                    invForecast?.summary?.healthy ??
                    predictions.filter((p) => p.risk_level === 'Healthy').length;

                  return (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm">
                          <p className="text-xs text-[#78716C]">Critical Shortages</p>
                          <p className="mt-1 text-2xl font-bold text-[#DC2626]">{criticalCount}</p>
                        </div>
                        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm">
                          <p className="text-xs text-[#78716C]">Reorder Warnings</p>
                          <p className="mt-1 text-2xl font-bold text-[#D97706]">{warningCount}</p>
                        </div>
                        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm">
                          <p className="text-xs text-[#78716C]">Healthy Materials</p>
                          <p className="mt-1 text-2xl font-bold text-[#52796F]">{healthyCount}</p>
                        </div>
                      </div>

                      <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
                        <div className="md:hidden divide-y divide-[#E3D8C8]">
                          {predictions.map((f) => {
                            const dailyBurn = f.effective_daily_usage ?? f.avg_daily_consumption ?? 0;
                            const daysLeft = f.estimated_days_until_depletion ?? f.days_remaining;
                            const reorderQty =
                              f.suggested_reorder_quantity ?? f.recommended_reorder_qty ?? 0;
                            return (
                              <div key={f.material_id} className="p-4 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-sm text-[#292524] truncate">
                                      {f.name}
                                    </p>
                                    <p className="text-xs text-[#78716C]">
                                      Burn: {dailyBurn} {f.unit}/day
                                    </p>
                                  </div>
                                  <span
                                    className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                                      RISK_BADGE[f.risk_level] || 'bg-[#F0E9DC] text-[#78716C]'
                                    }`}
                                  >
                                    {f.risk_level}
                                  </span>
                                </div>
                                <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] p-2.5 text-xs">
                                  <div>
                                    <p className="text-[#78716C]">Available</p>
                                    <p className="font-bold text-[#292524]">
                                      {f.available_stock} {f.unit}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[#78716C]">Stockout</p>
                                    <p className="font-semibold text-[#292524]">
                                      {daysLeft != null ? `${daysLeft}d` : 'Stable'}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[#78716C]">Reorder</p>
                                    <p className="font-bold text-[#8B4513]">
                                      {reorderQty > 0 ? `+${reorderQty}` : 'OK'}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-sm text-left">
                            <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                              <tr>
                                <th className="px-4 py-3">Raw Material</th>
                                <th className="px-4 py-3">Available</th>
                                <th className="px-4 py-3">Daily Burn</th>
                                <th className="px-4 py-3">Days Until Stockout</th>
                                <th className="px-4 py-3">Risk Level</th>
                                <th className="px-4 py-3">Recommended Reorder</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E3D8C8]">
                              {predictions.map((f) => {
                                const dailyBurn =
                                  f.effective_daily_usage ?? f.avg_daily_consumption ?? 0;
                                const daysLeft =
                                  f.estimated_days_until_depletion ?? f.days_remaining;
                                const reorderQty =
                                  f.suggested_reorder_quantity ?? f.recommended_reorder_qty ?? 0;
                                return (
                                  <tr key={f.material_id} className="hover:bg-[#F0E9DC]/40">
                                    <td className="px-4 py-3 font-semibold text-[#292524]">
                                      {f.name}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-[#292524]">
                                      {f.available_stock} {f.unit}
                                    </td>
                                    <td className="px-4 py-3 text-xs text-[#78716C]">
                                      {dailyBurn} {f.unit}/day
                                    </td>
                                    <td className="px-4 py-3 text-xs font-semibold text-[#292524]">
                                      {daysLeft != null ? `${daysLeft} days` : 'Stable'}
                                    </td>
                                    <td className="px-4 py-3">
                                      <span
                                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                          RISK_BADGE[f.risk_level] || 'bg-[#F0E9DC] text-[#78716C]'
                                        }`}
                                      >
                                        {f.risk_level}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3 text-xs text-[#8B4513] font-semibold">
                                      {reorderQty > 0
                                        ? `+${reorderQty} ${f.unit}`
                                        : 'No action needed'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </>
            )}
          </div>
        )}

        {/* Tab 3: Demand Forecast */}
        {!isArtisan && activeTab === 'demand' && (
          <div className="space-y-4">
            {demLoading ? (
              <Loader label="Forecasting Kottravai order demand..." />
            ) : demError ? (
              <div className="bg-[#FFFCF5] border border-[#DC2626]/30 rounded-2xl p-5 text-sm text-[#DC2626]">
                {demError}
              </div>
            ) : (
              <>
                <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#292524]">
                        Sales & Demand Projection (Sample Trend + Live Orders)
                      </h3>
                      <p className="text-xs text-[#78716C]">
                        Trend direction: <strong>{demForecast?.trend_direction || 'Steady'}</strong>
                      </p>
                    </div>
                    <BarChart3 className="w-5 h-5 text-[#8B4513]" />
                  </div>
                  <div className="h-64 relative">
                    {demandChartData && (
                      <Bar
                        options={{ responsive: true, maintainAspectRatio: false }}
                        data={demandChartData}
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(demForecast?.forecast || []).map((f) => (
                    <div
                      key={f.month}
                      className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm"
                    >
                      <p className="text-xs font-semibold text-[#8B4513]">{f.month} Forecast</p>
                      <p className="mt-1 text-xl font-bold text-[#292524]">
                        {formatCurrency(f.predicted_amount)}
                      </p>
                      <p className="text-xs text-[#78716C] mt-0.5">
                        Estimated {f.predicted_orders} craft orders
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 4: Production Delay Detection & Order Completion Predictions */}
        {!isArtisan && activeTab === 'delays' && (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#292524]">
                  Production Delay Detection & Completion Predictions
                </h3>
                <p className="text-xs text-[#78716C]">
                  Predictive schedule health computed from planned vs completed units and target deadlines
                </p>
              </div>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#F0E9DC] text-[#78716C] border border-[#E3D8C8]">
                Predictive Heuristic (Demo)
              </span>
            </div>

            {delayLoading ? (
              <Loader label="Evaluating schedule risks..." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {delayPlans.map((plan) => {
                  const pct = Math.min(
                    100,
                    Math.round(((plan.completedQuantity || 0) / (plan.plannedQuantity || 1)) * 100)
                  );
                  const deadlineMs = new Date(plan.expectedEndDate).getTime();
                  const daysLeft = Math.ceil((deadlineMs - referenceNow) / (1000 * 60 * 60 * 24));
                  const atRisk =
                    plan.status !== 'Completed' && ((daysLeft <= 4 && pct < 75) || daysLeft < 0);
                  const predictedStatus =
                    plan.status === 'Completed'
                      ? 'Completed On Time'
                      : atRisk
                      ? 'Delay Risk — Reallocate Artisan'
                      : 'On Track for Deadline';

                  return (
                    <div
                      key={plan._id}
                      className="p-4 rounded-2xl bg-[#F0E9DC]/60 border border-[#E3D8C8] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={getProductImage(plan.product)}
                            alt={plan.product?.name}
                            onError={handleImageError()}
                            className="w-11 h-11 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#8B4513]">
                              {plan.planNumber} · {plan.order?.orderNumber}
                            </p>
                            <p className="text-sm font-semibold text-[#292524] truncate">
                              {plan.product?.name}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                            plan.status === 'Completed'
                              ? 'bg-[#52796F]/15 text-[#52796F]'
                              : atRisk
                              ? 'bg-[#DC2626]/15 text-[#DC2626]'
                              : 'bg-[#52796F]/15 text-[#52796F]'
                          }`}
                        >
                          {atRisk ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3" />
                          )}
                          {predictedStatus}
                        </span>
                      </div>
                      <div className="text-xs text-[#78716C] flex justify-between">
                        <span>Progress: {pct}% ({plan.completedQuantity}/{plan.plannedQuantity})</span>
                        <span>Due: {formatDate(plan.expectedEndDate)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Artisan Workload Recommendations */}
        {!isArtisan && activeTab === 'recommendations' && (
          <div className="space-y-4">
            {approveFeedback.text && (
              <div
                className={`px-4 py-3 rounded-2xl border text-sm ${
                  approveFeedback.type === 'error'
                    ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]'
                    : 'bg-[#52796F]/10 border-[#52796F]/30 text-[#52796F]'
                }`}
              >
                {approveFeedback.text}
              </div>
            )}

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <label className="block text-xs font-medium text-[#78716C] mb-1">
                  Production Plan
                </label>
                <select
                  value={selectedPlanId}
                  onChange={(e) => {
                    setRecLoading(true);
                    setSelectedPlanId(e.target.value);
                  }}
                  className={`w-full ${inputClass}`}
                >
                  {productions.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.planNumber} — {p.product?.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:w-44">
                <label className="block text-xs font-medium text-[#78716C] mb-1">
                  Piece Rate (₹/unit)
                </label>
                <input
                  type="number"
                  min="1"
                  value={assignRate}
                  onChange={(e) => setAssignRate(e.target.value)}
                  className={`w-full ${inputClass}`}
                />
              </div>
            </div>

            {recLoading ? (
              <Loader label="Matching skilled artisans..." />
            ) : recError ? (
              <div className="bg-[#FFFCF5] border border-[#DC2626]/30 rounded-2xl p-5 text-sm text-[#DC2626]">
                {recError}
              </div>
            ) : (recData?.recommendations || []).length === 0 ? (
              <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-6 text-center text-sm text-[#78716C]">
                {recData?.production?.unassignedQuantity === 0
                  ? `All ${recData.production.plannedQuantity} planned units for ${recData.production.planNumber} are already assigned.`
                  : 'No active artisans available to recommend for this production plan.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(recData?.recommendations || []).map((rec) => (
                  <div
                    key={rec.artisan_id}
                    className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-[#292524]">{rec.name}</h4>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#8B4513]/15 text-[#8B4513]">
                          Match {rec.match_score}%
                        </span>
                      </div>
                      <p className="text-xs text-[#78716C] mt-1">
                        Suggested Batch: <strong>{rec.recommended_quantity} units</strong>
                      </p>
                      <p className="text-xs text-[#78716C] mt-1">
                        {rec.rationale || (rec.reasons || []).join(' • ')}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      loading={approvingId === rec.artisan_id}
                      onClick={() => handleApproveAssignment(rec)}
                    >
                      Approve & Assign
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </MainLayout>
  );
}
