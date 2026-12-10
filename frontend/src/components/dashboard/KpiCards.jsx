import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  Factory,
  IndianRupee,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatCurrency, formatNumber } from '../../utils/formatters';

export default function KpiCards({ overview }) {
  const { t } = useTranslation();
  const cards = [
    {
      label: 'Total Orders',
      value: overview.totalOrders ?? 0,
      icon: ShoppingBag,
      tone: 'text-[#8B4513]',
      badgeBg: 'bg-[#8B4513]/10',
    },
    {
      label: 'Pending Orders',
      value: overview.pendingOrders ?? 0,
      icon: Clock,
      tone: 'text-[#D97706]',
      badgeBg: 'bg-[#D97706]/10',
    },
    {
      label: 'Completed Orders',
      value: overview.completedOrders ?? 0,
      icon: CheckCircle2,
      tone: 'text-[#52796F]',
      badgeBg: 'bg-[#52796F]/10',
    },
    {
      label: 'Total Revenue',
      value: formatCurrency(overview.totalRevenue ?? 0),
      icon: IndianRupee,
      tone: 'text-[#52796F]',
      badgeBg: 'bg-[#52796F]/10',
    },
    {
      label: 'Active Artisans',
      value: overview.totalArtisans ?? 0,
      icon: Users,
      tone: 'text-[#8B4513]',
      badgeBg: 'bg-[#8B4513]/10',
    },
    {
      label: 'Raw Material Stock',
      value: `${formatNumber(Math.round(overview.rawMaterialStock ?? 0))} ${t('units')}`,
      icon: Boxes,
      tone: 'text-[#8B4513]',
      badgeBg: 'bg-[#D4A373]/25',
    },
    {
      label: 'Production Progress',
      value: `${overview.productionProgressPct ?? 0}%`,
      icon: Factory,
      tone: 'text-[#52796F]',
      badgeBg: 'bg-[#52796F]/10',
    },
    {
      label: 'Pending Artisan Payments',
      value: formatCurrency(overview.pendingArtisanPayments ?? 0),
      icon: ClipboardList,
      tone: 'text-[#D97706]',
      badgeBg: 'bg-[#D97706]/10',
    },
    {
      label: 'Inventory Valuation',
      value: formatCurrency(overview.totalInventoryValue ?? 0),
      icon: Wallet,
      tone: 'text-[#52796F]',
      badgeBg: 'bg-[#52796F]/10',
    },
    {
      label: 'Low-Stock Alerts',
      value: overview.lowStockMaterials ?? 0,
      icon: AlertTriangle,
      tone: overview.lowStockMaterials > 0 ? 'text-[#DC2626]' : 'text-[#52796F]',
      badgeBg: overview.lowStockMaterials > 0 ? 'bg-[#DC2626]/10' : 'bg-[#52796F]/10',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm hover:border-[#D4A373] transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#78716C] leading-tight">{t(card.label)}</span>
              <div className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${card.badgeBg}`}>
                <Icon className={`w-4 h-4 ${card.tone}`} />
              </div>
            </div>
            <p className="mt-3 text-lg sm:text-xl font-bold text-[#292524] truncate">
              {card.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}
