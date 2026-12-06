import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar, Doughnut, Pie } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

const PIE_COLORS = ['#2563EB', '#3B82F6', '#F59E0B', '#22C55E', '#8B5CF6', '#EF4444', '#64748B'];

function ChartCard({ title, subtitle, empty, children }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm flex flex-col">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-[#111827]">{title}</h3>
        {subtitle && <p className="text-xs text-[#6B7280]">{subtitle}</p>}
      </div>
      <div className="h-60 relative">
        {empty ? (
          <div className="h-full flex items-center justify-center text-xs text-[#6B7280]">
            No data recorded yet
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

export default function DashboardCharts({ salesData, productionData }) {
  const monthlySales = salesData?.monthlySales || [];
  const orderStatuses = salesData?.orderStatusBreakdown || [];
  const productionProgress = productionData?.productionProgress || [];
  const artisanProductivity = productionData?.artisanProductivity || [];
  const inventoryStock = productionData?.inventoryStock || [];
  const quality = productionData?.qualitySummary || { accepted: 0, rejected: 0 };

  const baseBarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
  };

  const baseCircleOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
      <ChartCard
        title="Monthly Sales"
        subtitle="Order revenue aggregated by month (₹)"
        empty={monthlySales.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: monthlySales.map((m) => m.month),
            datasets: [
              {
                label: 'Sales (₹)',
                data: monthlySales.map((m) => m.totalSales),
                backgroundColor: '#2563EB',
                borderRadius: 6,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title="Order Status Distribution"
        subtitle="Breakdown across workflow stages"
        empty={orderStatuses.length === 0}
      >
        <Pie
          options={baseCircleOptions}
          data={{
            labels: orderStatuses.map((s) => s.status),
            datasets: [
              {
                data: orderStatuses.map((s) => s.count),
                backgroundColor: PIE_COLORS.slice(0, orderStatuses.length),
                borderWidth: 1,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title="Production Progress"
        subtitle="Planned vs completed units per plan"
        empty={productionProgress.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: productionProgress.map((p) => p.planNumber),
            datasets: [
              {
                label: 'Planned',
                data: productionProgress.map((p) => p.plannedQuantity),
                backgroundColor: '#CBD5E1',
                borderRadius: 4,
              },
              {
                label: 'Completed',
                data: productionProgress.map((p) => p.completedQuantity),
                backgroundColor: '#2563EB',
                borderRadius: 4,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title="Artisan Productivity"
        subtitle="Assigned vs completed units by artisan"
        empty={artisanProductivity.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: artisanProductivity.map((a) => a.name),
            datasets: [
              {
                label: 'Assigned',
                data: artisanProductivity.map((a) => a.assignedQuantity),
                backgroundColor: '#93C5FD',
                borderRadius: 4,
              },
              {
                label: 'Completed',
                data: artisanProductivity.map((a) => a.completedQuantity),
                backgroundColor: '#22C55E',
                borderRadius: 4,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title="Inventory Stock Levels"
        subtitle="Available stock vs minimum threshold"
        empty={inventoryStock.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: inventoryStock.map((m) => m.name),
            datasets: [
              {
                label: 'Available',
                data: inventoryStock.map((m) => m.availableStock),
                backgroundColor: '#3B82F6',
                borderRadius: 4,
              },
              {
                label: 'Minimum',
                data: inventoryStock.map((m) => m.minimumStock),
                backgroundColor: '#F59E0B',
                borderRadius: 4,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title="Quality Inspection Results"
        subtitle="Accepted vs rejected units across inspections"
        empty={quality.accepted + quality.rejected === 0}
      >
        <Doughnut
          options={baseCircleOptions}
          data={{
            labels: ['Accepted', 'Rejected'],
            datasets: [
              {
                data: [quality.accepted, quality.rejected],
                backgroundColor: ['#22C55E', '#EF4444'],
                borderWidth: 1,
              },
            ],
          }}
        />
      </ChartCard>
    </div>
  );
}
