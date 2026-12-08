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
import { useTranslation } from 'react-i18next';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend);

const PIE_COLORS = [
  '#8B4513',
  '#52796F',
  '#D4A373',
  '#D97706',
  '#A66E38',
  '#6B8F86',
  '#DC2626',
  '#78716C',
];

function ChartCard({ title, subtitle, empty, children }) {
  const { t } = useTranslation();
  return (
    <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-[#292524]">{title}</h3>
        {subtitle && <p className="text-xs text-[#78716C]">{subtitle}</p>}
      </div>
      <div className="h-60 relative">
        {empty ? (
          <div className="h-full flex items-center justify-center text-xs text-[#78716C]">
            {t('No data recorded yet')}
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

export default function DashboardCharts({ salesData, productionData }) {
  const { t } = useTranslation();
  const monthlySales = salesData?.monthlySales || [];
  const orderStatuses = salesData?.orderStatusBreakdown || [];
  const productionProgress = productionData?.productionProgress || [];
  const artisanProductivity = productionData?.artisanProductivity || [];
  const inventoryStock = productionData?.inventoryStock || [];
  const quality = productionData?.qualitySummary || { accepted: 0, rejected: 0 };

  const baseBarOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: { boxWidth: 12, font: { size: 11 }, color: '#292524' },
      },
    },
    scales: {
      x: { ticks: { color: '#78716C', font: { size: 11 } }, grid: { color: '#F0E9DC' } },
      y: { ticks: { color: '#78716C', font: { size: 11 } }, grid: { color: '#F0E9DC' } },
    },
  };

  const baseCircleOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: { boxWidth: 12, font: { size: 11 }, color: '#292524' },
      },
    },
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
      <ChartCard
        title={t('Monthly Revenue')}
        subtitle={t('Kottravai order value aggregated by month (₹)')}
        empty={monthlySales.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: monthlySales.map((m) => m.month),
            datasets: [
              {
                label: t('Revenue (₹)'),
                data: monthlySales.map((m) => m.totalSales),
                backgroundColor: '#8B4513',
                borderRadius: 6,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title={t('Order Status Breakdown')}
        subtitle={t('Distribution across Kottravai order stages')}
        empty={orderStatuses.length === 0}
      >
        <Pie
          options={baseCircleOptions}
          data={{
            labels: orderStatuses.map((s) => t(s.status)),
            datasets: [
              {
                data: orderStatuses.map((s) => s.count),
                backgroundColor: PIE_COLORS.slice(0, orderStatuses.length),
                borderColor: '#FFFCF5',
                borderWidth: 2,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title={t('Production Overview')}
        subtitle={t('Planned vs completed units per Kottravai batch')}
        empty={productionProgress.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: productionProgress.map((p) => p.planNumber),
            datasets: [
              {
                label: t('Planned'),
                data: productionProgress.map((p) => p.plannedQuantity),
                backgroundColor: '#D4A373',
                borderRadius: 4,
              },
              {
                label: t('Completed'),
                data: productionProgress.map((p) => p.completedQuantity),
                backgroundColor: '#52796F',
                borderRadius: 4,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title={t('Artisan Craft Output')}
        subtitle={t('Assigned vs completed handcrafted units')}
        empty={artisanProductivity.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: artisanProductivity.map((a) => a.name),
            datasets: [
              {
                label: t('Assigned'),
                data: artisanProductivity.map((a) => a.assignedQuantity),
                backgroundColor: '#D4A373',
                borderRadius: 4,
              },
              {
                label: t('Completed'),
                data: artisanProductivity.map((a) => a.completedQuantity),
                backgroundColor: '#8B4513',
                borderRadius: 4,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title={t('Raw Material Stock vs Minimum')}
        subtitle={t('Natural craft inputs against reorder thresholds')}
        empty={inventoryStock.length === 0}
      >
        <Bar
          options={baseBarOptions}
          data={{
            labels: inventoryStock.map((m) => m.name),
            datasets: [
              {
                label: t('Available'),
                data: inventoryStock.map((m) => m.availableStock),
                backgroundColor: '#52796F',
                borderRadius: 4,
              },
              {
                label: t('Minimum'),
                data: inventoryStock.map((m) => m.minimumStock),
                backgroundColor: '#D97706',
                borderRadius: 4,
              },
            ],
          }}
        />
      </ChartCard>

      <ChartCard
        title={t('Quality Inspection Results')}
        subtitle={t('Accepted vs rework/rejected handcrafted units')}
        empty={quality.accepted + quality.rejected === 0}
      >
        <Doughnut
          options={baseCircleOptions}
          data={{
            labels: [t('Accepted'), t('Rejected')],
            datasets: [
              {
                data: [quality.accepted, quality.rejected],
                backgroundColor: ['#52796F', '#DC2626'],
                borderColor: '#FFFCF5',
                borderWidth: 2,
              },
            ],
          }}
        />
      </ChartCard>
    </div>
  );
}
