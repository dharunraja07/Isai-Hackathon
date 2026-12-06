import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Factory,
  IndianRupee,
  ShoppingBag,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export default function KpiCards({ overview }) {
  const cards = [
    { label: 'Total Orders', value: overview.totalOrders, icon: ShoppingBag, tone: 'text-[#2563EB]' },
    { label: 'Pending Orders', value: overview.pendingOrders, icon: Clock, tone: 'text-[#F59E0B]' },
    {
      label: 'Completed Orders',
      value: overview.completedOrders,
      icon: CheckCircle2,
      tone: 'text-[#22C55E]',
    },
    {
      label: 'Total Customers',
      value: overview.totalCustomers,
      icon: UserCheck,
      tone: 'text-[#2563EB]',
    },
    { label: 'Active Artisans', value: overview.totalArtisans, icon: Users, tone: 'text-[#2563EB]' },
    {
      label: 'Active Production',
      value: overview.activeProductionPlans,
      icon: Factory,
      tone: 'text-indigo-600',
    },
    {
      label: 'Inventory Value',
      value: formatCurrency(overview.totalInventoryValue),
      icon: IndianRupee,
      tone: 'text-[#22C55E]',
    },
    {
      label: 'Low-Stock Materials',
      value: overview.lowStockMaterials,
      icon: AlertTriangle,
      tone: 'text-[#EF4444]',
    },
    {
      label: 'Paid Wages',
      value: formatCurrency(overview.totalPayments),
      icon: Wallet,
      tone: 'text-[#22C55E]',
    },
    {
      label: 'Pending Wages',
      value: formatCurrency(overview.pendingArtisanPayments),
      icon: ClipboardList,
      tone: 'text-[#F59E0B]',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#6B7280] leading-tight">{card.label}</span>
              <Icon className={`w-4 h-4 shrink-0 ${card.tone}`} />
            </div>
            <p className="mt-2.5 text-lg sm:text-xl font-bold text-[#111827] truncate">
              {card.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}
