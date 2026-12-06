import { AlertCircle, CalendarCheck, CheckCircle2, Factory, Sparkles, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Loader from '../../components/common/Loader';
import DashboardCharts from '../../components/charts/DashboardCharts';
import KpiCards from '../../components/dashboard/KpiCards';
import MainLayout from '../../components/layout/MainLayout';
import { useAuth } from '../../hooks/useAuth';
import api from '../../services/api';
import { formatCurrency } from '../../utils/formatters';

export default function Dashboard() {
  const { user } = useAuth();
  const isArtisan = user?.role === 'Artisan';

  const [overview, setOverview] = useState(null);
  const [salesData, setSalesData] = useState(null);
  const [productionData, setProductionData] = useState(null);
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
        ];

    Promise.all(requests)
      .then(([ovRes, salesRes, prodRes]) => {
        if (ignore) return;
        setOverview(ovRes.data?.data || null);
        if (!isArtisan) {
          setSalesData(salesRes?.data?.data || null);
          setProductionData(prodRes?.data?.data || null);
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

  return (
    <MainLayout title="Dashboard">
      {loading ? (
        <Loader label="Loading cluster analytics..." />
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-xl p-6 flex items-center gap-2 text-sm text-[#EF4444]">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      ) : isArtisan ? (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
                Artisan Workspace
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#111827]">
                Welcome, {overview?.artisanName || user?.name}
              </h2>
              <p className="mt-0.5 text-sm text-[#6B7280]">
                Track your assigned tasks, attendance, and wage payouts.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/production"
                className="px-4 py-2 rounded-lg text-sm font-medium bg-[#2563EB] text-white hover:bg-blue-700 transition"
              >
                Update My Work
              </Link>
              <Link
                to="/ai-assistant"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 bg-white text-[#111827] hover:bg-slate-50 transition"
              >
                <Sparkles className="w-4 h-4 text-[#2563EB]" />
                AI Helper
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Assigned Tasks</span>
                <Factory className="w-4 h-4 text-[#2563EB]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#111827]">
                {overview?.personal?.assignedTasks || 0}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Units Completed</span>
                <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#111827]">
                {overview?.personal?.completedUnits || 0} / {overview?.personal?.assignedUnits || 0}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Working Days</span>
                <CalendarCheck className="w-4 h-4 text-[#2563EB]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#111827]">
                {overview?.personal?.workingDays || 0}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>Pending Wages</span>
                <Wallet className="w-4 h-4 text-[#F59E0B]" />
              </div>
              <p className="mt-2 text-2xl font-bold text-[#111827]">
                {formatCurrency(overview?.personal?.pendingPaymentsAmount || 0)}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-[#111827]">
                Cluster Operations Overview
              </h2>
              <p className="text-xs sm:text-sm text-[#6B7280]">
                Real-time metrics aggregated from MongoDB
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/orders"
                className="px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium bg-[#2563EB] text-white hover:bg-blue-700 transition"
              >
                Manage Orders
              </Link>
              <Link
                to="/reports"
                className="px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium border border-slate-200 bg-white text-[#111827] hover:bg-slate-50 transition"
              >
                Export Reports
              </Link>
              <Link
                to="/ai-assistant"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium border border-slate-200 bg-white text-[#111827] hover:bg-slate-50 transition"
              >
                <Sparkles className="w-4 h-4 text-[#2563EB]" />
                AI Insights
              </Link>
            </div>
          </div>

          {overview?.overview && <KpiCards overview={overview.overview} />}

          <DashboardCharts salesData={salesData} productionData={productionData} />
        </div>
      )}
    </MainLayout>
  );
}
