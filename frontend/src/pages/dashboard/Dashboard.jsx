import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Factory,
  PackageCheck,
  RefreshCw,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardCharts from '../../components/charts/DashboardCharts';
import ArtisanAvatar from '../../components/common/ArtisanAvatar';
import Loader from '../../components/common/Loader';
import KpiCards from '../../components/dashboard/KpiCards';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatAiErrorMessage } from '../../utils/aiError';
import { formatCurrency, formatDate } from '../../utils/formatters';
import {
  KOTTRAVAI_HERO,
  getProductImage,
  handleImageError,
} from '../../utils/productImages';

const BRIEFING_SEVERITY = {
  critical: 'bg-[#DC2626]/10 border-[#DC2626]/25 text-[#DC2626]',
  warning: 'bg-[#D97706]/10 border-[#D97706]/25 text-[#D97706]',
  info: 'bg-[#8B4513]/10 border-[#8B4513]/25 text-[#8B4513]',
  success: 'bg-[#52796F]/10 border-[#52796F]/25 text-[#52796F]',
};

function DailyBriefingCard({ briefing, refreshing, notice, onRefresh, visible = true }) {
  if (!visible || (!briefing && !refreshing && !notice)) return null;

  return (
    <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#52796F]/15 text-[#52796F] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#292524]">Morning AI Daily Briefing</h3>
              {briefing && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F0E9DC] text-[#78716C] border border-[#E3D8C8]">
                  {briefing.source?.startsWith('gemini') ? 'Gemini AI' : 'Live Cluster Summary'}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#78716C] leading-relaxed">
              {refreshing && !briefing
                ? 'Generating AI cluster summary...'
                : briefing?.summary}
            </p>
            {notice && <p className="mt-1 text-xs font-medium text-[#D97706]">{notice}</p>}
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 self-start sm:self-center px-3 py-1.5 rounded-xl border border-[#E3D8C8] bg-[#F0E9DC]/70 text-xs font-medium text-[#292524] hover:border-[#D4A373] disabled:opacity-50 transition cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {(briefing?.items || []).length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {briefing.items.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-xl bg-[#F0E9DC]/55 border border-[#E3D8C8] flex items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <span
                  className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    BRIEFING_SEVERITY[item.severity] || BRIEFING_SEVERITY.info
                  }`}
                >
                  {item.severity === 'critical'
                    ? 'Urgent'
                    : item.severity === 'warning'
                      ? 'Attention'
                      : item.severity === 'success'
                        ? 'On Track'
                        : 'Action'}
                </span>
                <p className="text-xs font-semibold text-[#292524]">{item.title}</p>
                <p className="text-[11px] text-[#78716C] leading-relaxed">{item.detail}</p>
              </div>
              {item.actionTo && (
                <Link
                  to={item.actionTo}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B4513] hover:underline shrink-0 mt-0.5"
                >
                  {item.actionLabel || 'Open'}
                  <ArrowRight className="w-3 h-3" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const [overview, setOverview] = useState(null);
  const [salesData, setSalesData] = useState(null);
  const [productionData, setProductionData] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [briefing, setBriefing] = useState(null);
  const [showBriefing, setShowBriefing] = useState(false);
  const [refreshingBriefing, setRefreshingBriefing] = useState(false);
  const [briefingNotice, setBriefingNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;

    const coreRequests = isArtisan
      ? [api.get('/dashboard/overview')]
      : [
          api.get('/dashboard/overview'),
          api.get('/dashboard/sales'),
          api.get('/dashboard/production'),
        ];

    Promise.all(coreRequests)
      .then((results) => {
        if (ignore) return;
        setOverview(results[0].data?.data || null);
        if (!isArtisan) {
          setSalesData(results[1]?.data?.data || null);
          setProductionData(results[2]?.data?.data || null);
        }
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load dashboard analytics.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    if (isArtisan) {
      api
        .get('/ai/daily-briefing')
        .then((res) => {
          if (!ignore) setBriefing(res.data?.data || null);
        })
        .catch(() => {});
    }

    if (!isArtisan) {
      api
        .get('/ai/inventory-forecast')
        .then((res) => {
          if (!ignore) setAiSummary(res.data?.data || null);
        })
        .catch(() => {});
    }

    return () => {
      ignore = true;
    };
  }, [isArtisan]);

  const refreshBriefing = useCallback(async (forceRefresh = true) => {
    const shouldForce = forceRefresh === true;
    setRefreshingBriefing(true);
    setBriefingNotice('');
    try {
      const res = await api.get('/ai/daily-briefing', {
        params: shouldForce ? { refresh: 'true' } : undefined,
      });
      setBriefing(res.data?.data || null);
    } catch (err) {
      setBriefingNotice(
        formatAiErrorMessage(err, 'Unable to load AI briefing right now.')
      );
    } finally {
      setRefreshingBriefing(false);
    }
  }, []);

  const handleToggleBriefing = useCallback(() => {
    setShowBriefing((prev) => {
      const next = !prev;
      if (next && !briefing && !refreshingBriefing) {
        refreshBriefing(false);
      }
      return next;
    });
  }, [briefing, refreshingBriefing, refreshBriefing]);

  const recentOrders = overview?.recentOrders || [];
  const lowStockAlerts = overview?.lowStockAlerts || [];
  const recentArtisanActivity = overview?.recentArtisanActivity || [];
  const aiInsights = (aiSummary?.predictions || [])
    .filter((p) => p.risk_level !== 'Healthy')
    .slice(0, 3)
    .map((p) => ({
      summary: `${p.name} (${p.risk_level}): ${p.available_stock} ${p.unit} left${
        p.estimated_days_until_depletion !== null
          ? ` — ~${p.estimated_days_until_depletion}d remaining`
          : ''
      }${p.suggested_reorder_quantity > 0 ? `. Reorder ${p.suggested_reorder_quantity} ${p.unit}.` : '.'}`,
    }));

  return (
    <MainLayout title="Dashboard">
      {loading ? (
        <Loader label="Loading Kottravai cluster analytics..." />
      ) : error ? (
        <div className="bg-[#FFFCF5] border border-[#DC2626]/30 rounded-2xl p-6 flex items-center gap-2 text-sm text-[#DC2626]">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      ) : isArtisan ? (
        <div className="space-y-5">
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8B4513]">
                Kottravai Artisan Workspace
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#292524]">
                Welcome, {overview?.artisanName || user?.name}
              </h2>
              <p className="mt-0.5 text-sm text-[#78716C]">
                Track your assigned craft batches, daily attendance, and piece-rate wage payouts.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/production"
                className="px-4 py-2 rounded-xl text-sm font-medium bg-[#8B4513] text-white hover:bg-[#73380E] transition"
              >
                Update My Work
              </Link>
            </div>
          </div>

          <DailyBriefingCard
            briefing={briefing}
            refreshing={refreshingBriefing}
            notice={briefingNotice}
            onRefresh={refreshBriefing}
          />

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#78716C]">
                <span>Assigned Tasks</span>
                <Factory className="w-4 h-4 text-[#8B4513]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#292524]">
                {overview?.personal?.assignedTasks || 0}
              </p>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#78716C]">
                <span>Units Completed</span>
                <CheckCircle2 className="w-4 h-4 text-[#52796F]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#292524]">
                {overview?.personal?.completedUnits || 0} / {overview?.personal?.assignedUnits || 0}
              </p>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#78716C]">
                <span>Working Days</span>
                <CalendarCheck className="w-4 h-4 text-[#8B4513]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#292524]">
                {overview?.personal?.workingDays || 0}
              </p>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#78716C]">
                <span>Pending Wages</span>
                <Wallet className="w-4 h-4 text-[#D97706]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#292524]">
                {formatCurrency(overview?.personal?.pendingPaymentsAmount || 0)}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Heritage Craft Executive Banner */}
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <img
                src={KOTTRAVAI_HERO}
                alt="Kottravai Heritage Craft"
                onError={handleImageError()}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-[#E3D8C8] shrink-0"
              />
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F0E9DC] text-[#8B4513] border border-[#E3D8C8]">
                  Kottravai (Revival of Heritage)
                </div>
                <h2 className="mt-1.5 text-lg sm:text-xl font-bold text-[#292524]">
                  Artisan Cluster Operations Overview
                </h2>
                <p className="text-xs sm:text-sm text-[#78716C]">
                  Real-time operational summary using verified Kottravai catalog items and demo cluster records.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Link
                to="/orders"
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-[#8B4513] text-white hover:bg-[#73380E] transition"
              >
                Manage Orders
              </Link>
              <Link
                to="/reports"
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border border-[#E3D8C8] bg-[#F0E9DC] text-[#292524] hover:border-[#D4A373] transition"
              >
                Export Reports
              </Link>
              <button
                type="button"
                onClick={handleToggleBriefing}
                aria-expanded={showBriefing}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition cursor-pointer ${
                  showBriefing
                    ? 'bg-[#52796F] text-white border-[#52796F]'
                    : 'border-[#E3D8C8] bg-[#FFFCF5] text-[#52796F] hover:bg-[#F0E9DC]'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                AI Summarise
              </button>
            </div>
          </div>

          <DailyBriefingCard
            briefing={briefing}
            refreshing={refreshingBriefing}
            notice={briefingNotice}
            onRefresh={() => refreshBriefing(true)}
            visible={showBriefing}
          />

          {overview?.overview && <KpiCards overview={overview.overview} />}

          <DashboardCharts salesData={salesData} productionData={productionData} />

          {/* Operational Feed: Recent Orders, Low-Stock Alerts, Artisan Activity & AI Insights */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            {/* Recent Orders with Actual Product Images */}
            <div className="xl:col-span-2 bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#292524]">Recent Kottravai Orders</h3>
                  <p className="text-xs text-[#78716C]">Latest customer orders with handcrafted SKU thumbnails</p>
                </div>
                <Link
                  to="/orders"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#8B4513] hover:underline"
                >
                  View all <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {recentOrders.length === 0 ? (
                <p className="text-xs text-[#78716C] py-6 text-center">No recent orders recorded.</p>
              ) : (
                <div className="divide-y divide-[#E3D8C8]">
                  {recentOrders.map((order) => {
                    const firstItem = order.items?.[0];
                    const product = firstItem?.product;
                    return (
                      <div key={order._id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={getProductImage(product)}
                            alt={firstItem?.productName || 'Kottravai product'}
                            onError={handleImageError()}
                            className="w-11 h-11 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#292524] truncate">
                              {order.orderNumber} · {order.customer?.name || 'Customer'}
                            </p>
                            <p className="text-xs text-[#78716C] truncate">
                              {firstItem?.productName}
                              {order.items?.length > 1 ? ` +${order.items.length - 1} more` : ''} ·{' '}
                              {formatDate(order.expectedDeliveryDate)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-[#292524]">
                            {formatCurrency(order.totalAmount)}
                          </p>
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F0E9DC] text-[#8B4513]">
                            {order.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Low-Stock Alerts & AI Recommendations */}
            <div className="space-y-5">
              <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                    <h3 className="text-sm font-semibold text-[#292524]">Low-Stock Material Alerts</h3>
                  </div>
                  <Link to="/procurement" className="text-xs font-medium text-[#8B4513] hover:underline">
                    Procure
                  </Link>
                </div>
                {lowStockAlerts.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-[#52796F] py-2">
                    <PackageCheck className="w-4 h-4" />
                    <span>All craft materials are safely above minimum threshold.</span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {lowStockAlerts.map((mat) => (
                      <div
                        key={mat._id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8]"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#292524] truncate">{mat.name}</p>
                          <p className="text-[11px] text-[#78716C]">
                            Min {mat.minimumStock} {mat.unit}
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-[#DC2626]/10 text-[#DC2626] shrink-0">
                          {mat.availableStock} {mat.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#52796F]" />
                    <h3 className="text-sm font-semibold text-[#292524]">AI Business Insights</h3>
                  </div>
                  <Link to="/ai-assistant" className="text-xs font-medium text-[#52796F] hover:underline">
                    Open AI
                  </Link>
                </div>
                {aiInsights.length > 0 ? (
                  <ul className="space-y-2">
                    {aiInsights.map((insight, idx) => (
                      <li
                        key={idx}
                        className="text-xs text-[#292524] bg-[#F0E9DC]/60 border border-[#E3D8C8] rounded-xl p-2.5 leading-relaxed"
                      >
                        {insight.summary || insight.message || insight.materialName || String(insight)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="space-y-2 text-xs text-[#78716C]">
                    <p className="p-2.5 rounded-xl bg-[#F0E9DC]/60 border border-[#E3D8C8] text-[#292524]">
                      Festive corporate hamper demand peaks for Executive Edit & Home Feast — prioritize coconut shell polish and rigid hamper boxes.
                    </p>
                    <p className="p-2.5 rounded-xl bg-[#F0E9DC]/60 border border-[#E3D8C8] text-[#292524]">
                      Review AI Insights to inspect raw material shortage timelines and artisan load balancing.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Artisan Activity */}
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-[#292524]">Recent Artisan Activity</h3>
                <p className="text-xs text-[#78716C]">
                  Live craft assignments across Kottravai artisan clusters (Demo records)
                </p>
              </div>
              <Link
                to="/artisans"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8B4513] hover:underline"
              >
                Artisan Directory <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {recentArtisanActivity.length === 0 ? (
              <p className="text-xs text-[#78716C] py-4 text-center">No recent artisan work updates.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {recentArtisanActivity.map((act) => (
                  <div
                    key={act._id}
                    className="p-3.5 rounded-2xl bg-[#F0E9DC]/55 border border-[#E3D8C8] flex items-start gap-3"
                  >
                    <ArtisanAvatar
                      artisan={act.artisan}
                      className="w-10 h-10 rounded-full border border-[#D4A373]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#292524] truncate">
                        {act.artisan?.name || 'Artisan'}
                      </p>
                      <p className="text-[11px] text-[#78716C] truncate">
                        {act.production?.product?.name || act.production?.planNumber || 'Craft Batch'}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className="font-medium text-[#8B4513]">
                          {act.completedQuantity ?? 0}/{act.assignedQuantity ?? 0} units
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FFFCF5] border border-[#E3D8C8] text-[#52796F]">
                          {act.status}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </MainLayout>
  );
}
