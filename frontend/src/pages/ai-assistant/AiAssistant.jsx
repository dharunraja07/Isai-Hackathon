import {
  AlertCircle,
  BarChart3,
  Bot,
  Boxes,
  CheckCircle2,
  Send,
  Sparkles,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency } from '../../utils/formatters';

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
  Critical: 'bg-red-50 text-[#EF4444]',
  Warning: 'bg-amber-50 text-[#F59E0B]',
  Healthy: 'bg-emerald-50 text-[#22C55E]',
};

export default function AiAssistant() {
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const [activeTab, setActiveTab] = useState('chat');

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: isArtisan
        ? 'Hello! Ask me about your assigned work, attendance, or personal payment status.'
        : 'Hello! Ask me about low-stock materials, delayed orders, production progress, pending wages, top artisans, or monthly sales.',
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

  const [productions, setProductions] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [recData, setRecData] = useState(null);
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState('');
  const [assignRate, setAssignRate] = useState('35');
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
            backgroundColor: '#2563EB',
            borderRadius: 6,
          },
          {
            label: 'Forecast Sales (₹)',
            data: [
              ...(demForecast.historical || []).map(() => null),
              ...(demForecast.forecast || []).map((f) => f.predicted_amount),
            ],
            backgroundColor: '#93C5FD',
            borderRadius: 6,
          },
        ],
      }
    : null;

  return (
    <MainLayout title="AI Assistant & Insights">
      <div className="space-y-5">
        {!isArtisan && (
          <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'chat'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              ERP Assistant
            </button>
            <button
              type="button"
              onClick={() => {
                if (!invForecast) setInvLoading(true);
                setActiveTab('inventory');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'inventory'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Boxes className="w-4 h-4" />
              Inventory Forecast
            </button>
            <button
              type="button"
              onClick={() => {
                if (!demForecast) setDemLoading(true);
                setActiveTab('demand');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'demand'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              Demand Forecast
            </button>
            <button
              type="button"
              onClick={() => {
                if (selectedPlanId) setRecLoading(true);
                setActiveTab('recommendations');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
                activeTab === 'recommendations'
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              Artisan Recommendations
            </button>
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-100 bg-slate-50/60">
              <p className="text-xs font-medium text-[#6B7280] mb-2">Suggested Questions</p>
              <div className="flex flex-wrap gap-2">
                {promptChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={asking}
                    onClick={() => sendQuestion(chip)}
                    className="px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-medium text-[#111827] hover:border-[#2563EB] hover:text-[#2563EB] transition cursor-pointer"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-4 max-h-[420px] overflow-y-auto">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-slate-100 text-[#111827]'
                    }`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#2563EB] mb-1">
                        <Bot className="w-3.5 h-3.5" />
                        <span>
                          {msg.source === 'gemini-2.5-flash'
                            ? 'Gemini ERP Assistant'
                            : 'Verified ERP Assistant'}
                        </span>
                      </div>
                    )}
                    <p>{msg.text}</p>
                    {msg.note && (
                      <p className="mt-2 text-[11px] text-[#6B7280] border-t border-slate-200 pt-1.5">
                        {msg.note}
                      </p>
                    )}
                  </div>
                </div>
              ))}
              {asking && (
                <div className="text-xs text-[#6B7280] flex items-center gap-2">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
                  Querying authorized ERP records...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(question);
              }}
              className="p-3 sm:p-4 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about stock, orders, production, or wages..."
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <Button type="submit" loading={asking} disabled={!question.trim()}>
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Ask</span>
              </Button>
            </form>
          </div>
        )}

        {!isArtisan && activeTab === 'inventory' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#111827]">
                  AI Inventory Depletion & Reorder Forecast
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Analyzes current stock, 30-day consumption history, and unconsumed production demand.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setInvLoading(true);
                  setInvForecast(null);
                }}
              >
                Refresh Forecast
              </Button>
            </div>

            {invLoading ? (
              <Loader label="Running inventory forecast..." />
            ) : invError ? (
              <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
                <AlertCircle className="w-4 h-4" />
                <span>{invError}</span>
              </div>
            ) : (
              invForecast && (
                <>
                  <div className="md:hidden divide-y divide-slate-100">
                    {invForecast.predictions.map((p) => (
                      <div key={p.material_id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#111827]">{p.name}</p>
                            <p className="text-xs text-[#6B7280]">
                              Stock: {p.available_stock} {p.unit} (Min {p.minimum_stock})
                            </p>
                          </div>
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              RISK_BADGE[p.risk_level] || ''
                            }`}
                          >
                            {p.risk_level}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                          <div>
                            <p className="text-[#6B7280]">Daily Usage</p>
                            <p className="font-semibold text-[#111827]">
                              {p.effective_daily_usage} {p.unit}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#6B7280]">Depletion</p>
                            <p className="font-semibold text-[#111827]">
                              {p.estimated_days_until_depletion !== null
                                ? `${p.estimated_days_until_depletion}d`
                                : '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#6B7280]">Reorder</p>
                            <p className="font-semibold text-[#2563EB]">
                              {p.suggested_reorder_quantity} {p.unit}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                          <th className="px-6 py-3">Material</th>
                          <th className="px-6 py-3">Available</th>
                          <th className="px-6 py-3">Daily Usage</th>
                          <th className="px-6 py-3">Upcoming Demand</th>
                          <th className="px-6 py-3">Est. Depletion</th>
                          <th className="px-6 py-3">Suggested Reorder</th>
                          <th className="px-6 py-3">Risk</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {invForecast.predictions.map((p) => (
                          <tr key={p.material_id} className="hover:bg-slate-50/60">
                            <td className="px-6 py-3.5 font-medium text-[#111827]">{p.name}</td>
                            <td className="px-6 py-3.5 text-[#6B7280]">
                              {p.available_stock} {p.unit}
                            </td>
                            <td className="px-6 py-3.5 text-[#6B7280]">
                              {p.effective_daily_usage} {p.unit}/day
                            </td>
                            <td className="px-6 py-3.5 text-[#6B7280]">
                              {p.upcoming_production_demand} {p.unit}
                            </td>
                            <td className="px-6 py-3.5 font-semibold text-[#111827]">
                              {p.estimated_days_until_depletion !== null
                                ? `${p.estimated_days_until_depletion} days`
                                : 'Stable (0 usage)'}
                            </td>
                            <td className="px-6 py-3.5 font-semibold text-[#2563EB]">
                              {p.suggested_reorder_quantity > 0
                                ? `${p.suggested_reorder_quantity} ${p.unit} (${formatCurrency(
                                    p.estimated_reorder_cost
                                  )})`
                                : '—'}
                            </td>
                            <td className="px-6 py-3.5">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  RISK_BADGE[p.risk_level] || ''
                                }`}
                              >
                                {p.risk_level}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )
            )}
          </div>
        )}

        {!isArtisan && activeTab === 'demand' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#2563EB]" />
                <div>
                  <h2 className="text-base font-semibold text-[#111827]">
                    Order Demand Forecast
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Method: {demForecast?.method || 'Loading...'}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setDemLoading(true);
                  setDemForecast(null);
                }}
              >
                Recalculate
              </Button>
            </div>

            {demLoading ? (
              <Loader label="Running Pandas & Scikit-learn forecast..." />
            ) : demError ? (
              <div className="flex items-center gap-2 text-sm text-[#EF4444]">
                <AlertCircle className="w-4 h-4" />
                <span>{demError}</span>
              </div>
            ) : (
              demForecast && (
                <>
                  <div
                    className={`p-3.5 rounded-xl border text-xs ${
                      demForecast.sufficient_data
                        ? 'bg-blue-50 border-blue-200 text-[#2563EB]'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {demForecast.limitation_message}
                  </div>

                  {demandChartData && demForecast.historical.length > 0 && (
                    <div className="h-64 sm:h-72">
                      <Bar
                        data={demandChartData}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          plugins: { legend: { position: 'top' } },
                        }}
                      />
                    </div>
                  )}

                  {demForecast.forecast.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {demForecast.forecast.map((f) => (
                        <div
                          key={f.month}
                          className="p-4 rounded-xl bg-slate-50 border border-slate-200"
                        >
                          <p className="text-xs font-medium text-[#6B7280]">{f.month}</p>
                          <p className="mt-1 text-lg font-bold text-[#111827]">
                            {formatCurrency(f.predicted_amount)}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            Est. Volume: {f.predicted_quantity} units
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )
            )}
          </div>
        )}

        {!isArtisan && activeTab === 'recommendations' && (
          <div className="space-y-4">
            {approveFeedback.text && (
              <div
                className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between ${
                  approveFeedback.type === 'error'
                    ? 'bg-red-50 border-red-200 text-[#EF4444]'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                <span>{approveFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setApproveFeedback({ type: '', text: '' })}
                  className="text-xs font-medium underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
                <select
                  value={selectedPlanId}
                  onChange={(e) => {
                    setRecLoading(true);
                    setSelectedPlanId(e.target.value);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB] sm:w-80"
                >
                  <option value="">Select production plan...</option>
                  {productions.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.planNumber} — {p.product?.name} ({p.status})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#6B7280]">Rate/unit (₹):</span>
                  <input
                    type="number"
                    min="0"
                    value={assignRate}
                    onChange={(e) => setAssignRate(e.target.value)}
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <span className="text-xs text-[#6B7280]">
                Manager approval required before assigning
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {recLoading ? (
                <Loader label="Scoring artisans by skills, workload & attendance..." />
              ) : recError ? (
                <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
                  <AlertCircle className="w-4 h-4" />
                  <span>{recError}</span>
                </div>
              ) : !recData ? (
                <div className="p-10 text-center text-sm text-[#6B7280]">
                  Select a production plan to view AI artisan recommendations.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recData.recommendations.map((rec) => (
                    <div
                      key={rec.artisan_id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2.5">
                          <p className="font-semibold text-[#111827]">{rec.name}</p>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-[#2563EB]">
                            Score: {rec.match_score}/100
                          </span>
                        </div>
                        <p className="text-xs text-[#6B7280]">
                          Skills: {(rec.skills || []).join(', ') || 'General'} • Pending:{' '}
                          {rec.current_pending_units} units • Attendance:{' '}
                          {rec.recent_attendance_status}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {rec.reasons.map((r) => (
                            <span
                              key={r}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-[11px] text-emerald-700"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {r}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <div className="text-left sm:text-right text-xs">
                          <p className="text-[#6B7280]">Suggested Qty</p>
                          <p className="font-bold text-[#111827] text-sm">
                            {rec.recommended_quantity} units
                          </p>
                        </div>
                        <Button
                          size="sm"
                          disabled={
                            recData.production?.unassignedQuantity <= 0 ||
                            approvingId === rec.artisan_id
                          }
                          loading={approvingId === rec.artisan_id}
                          onClick={() => handleApproveAssignment(rec)}
                        >
                          {recData.production?.unassignedQuantity <= 0
                            ? 'Plan Fully Assigned'
                            : 'Approve & Assign'}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
