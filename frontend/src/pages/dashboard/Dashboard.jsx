import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Factory,
  PackageCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardCharts from '../../components/charts/DashboardCharts';
import Loader from '../../components/common/Loader';
import KpiCards from '../../components/dashboard/KpiCards';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import {
  KOTTRAVAI_ARTISAN_FALLBACK,
  KOTTRAVAI_HERO,
  getArtisanPhoto,
  getProductImage,
  handleImageError,
} from '../../utils/productImages';

export default function Dashboard() {
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const [overview, setOverview] = useState(null);
  const [salesData, setSalesData] = useState(null);
  const [productionData, setProductionData] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;

    const requests = isArtisan
      ? [api.get('/dashboard/overview')]
      : [
          api.get('/dashboard/overview'),
          api.get('/dashboard/sales'),
          api.get('/dashboard/production'),
          api.get('/ai/inventory-forecast').catch(() => null),
        ];

    Promise.all(requests)
      .then(([ovRes, salesRes, prodRes, aiRes]) => {
        if (ignore) return;
        setOverview(ovRes.data?.data || null);
        if (!isArtisan) {
          setSalesData(salesRes?.data?.data || null);
          setProductionData(prodRes?.data?.data || null);
          setAiSummary(aiRes?.data?.data || null);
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

    return () => {
      ignore = true;
    };
  }, [isArtisan]);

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
              <Link
                to="/ai-assistant"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium border border-[#E3D8C8] bg-[#F0E9DC] text-[#292524] hover:border-[#D4A373] transition"
              >
                <Sparkles className="w-4 h-4 text-[#8B4513]" />
                AI Helper
              </Link>
            </div>
          </div>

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
              <Link
                to="/ai-assistant"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border border-[#E3D8C8] bg-[#FFFCF5] text-[#52796F] hover:bg-[#F0E9DC] transition"
              >
                <Sparkles className="w-4 h-4" />
                AI Insights
              </Link>
            </div>
          </div>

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
                    <img
                      src={getArtisanPhoto(act.artisan)}
                      alt={act.artisan?.name || 'Kottravai Artisan'}
                      onError={handleImageError(KOTTRAVAI_ARTISAN_FALLBACK)}
                      className="w-10 h-10 rounded-full object-cover border border-[#D4A373] shrink-0"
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
