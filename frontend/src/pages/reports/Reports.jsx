import { AlertCircle, Download, FileBarChart2, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency } from '../../utils/formatters';

function downloadCsv(filename, headers, rows) {
  const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const { i18n } = useTranslation();
  const [overview, setOverview] = useState(null);
  const [sales, setSales] = useState(null);
  const [production, setProduction] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generatedAtDate] = useState(() => new Date());
  const generatedAt = new Intl.DateTimeFormat(
    i18n.resolvedLanguage?.startsWith('ta') ? 'ta-IN' : 'en-IN',
    { dateStyle: 'medium', timeStyle: 'short' }
  ).format(generatedAtDate);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get('/dashboard/overview'),
      api.get('/dashboard/sales'),
      api.get('/dashboard/production'),
      api.get('/materials', { params: { limit: 100 } }),
      api.get('/payments', { params: { limit: 100 } }),
    ])
      .then(([ovRes, salesRes, prodRes, matRes, payRes]) => {
        if (ignore) return;
        setOverview(ovRes.data?.data?.overview || null);
        setSales(salesRes.data?.data || null);
        setProduction(prodRes.data?.data || null);
        setMaterials(matRes.data?.data?.materials || []);
        setPayments(payRes.data?.data?.payments || []);
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load report data.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  function exportInventoryCsv() {
    downloadCsv(
      'kottravai-erp-inventory-report.csv',
      ['Material', 'Category', 'Available Stock', 'Minimum Stock', 'Unit', 'Unit Cost', 'Total Value'],
      materials.map((m) => [
        m.name,
        m.category,
        m.availableStock,
        m.minimumStock,
        m.unit,
        m.unitCost,
        (m.availableStock * m.unitCost).toFixed(2),
      ])
    );
  }

  function exportPaymentsCsv() {
    downloadCsv(
      'kottravai-erp-payments-report.csv',
      ['Payment #', 'Artisan', 'Type', 'Amount (INR)', 'Status'],
      payments.map((p) => [
        p.paymentNumber || '',
        p.artisan?.name || '',
        p.paymentType,
        p.amount,
        p.paymentStatus,
      ])
    );
  }

  return (
    <MainLayout title="Reports & Exports">
      {loading ? (
        <Loader label="Generating Kottravai operational reports..." />
      ) : error ? (
        <div className="bg-[#FFFCF5] border border-[#DC2626]/30 rounded-2xl p-6 flex items-center gap-2 text-sm text-[#DC2626]">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-2.5">
              <FileBarChart2 className="w-5 h-5 text-[#8B4513]" />
              <div>
                <h2 className="text-base font-bold text-[#292524]">
                  Kottravai Operational Summary
                </h2>
                <p className="text-xs text-[#78716C]">
                  Print or save as PDF, or export live CSV datasets
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={exportInventoryCsv}>
                <Download className="w-3.5 h-3.5" />
                Inventory CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={exportPaymentsCsv}>
                <Download className="w-3.5 h-3.5" />
                Payments CSV
              </Button>
              <Button size="sm" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </Button>
            </div>
          </div>

          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-5 sm:p-6 shadow-sm space-y-6">
            <div className="border-b border-[#E3D8C8] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[#8B4513]">
                  Kottravai Cluster Performance Report
                </h3>
                <p className="text-xs text-[#78716C]">Generated on {generatedAt}</p>
              </div>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F0E9DC] text-[#52796F] border border-[#E3D8C8]">
                Live Database Aggregation (Demo Records)
              </span>
            </div>

            {overview && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8]">
                  <p className="text-xs text-[#78716C]">Total Orders</p>
                  <p className="mt-1 font-bold text-[#292524]">{overview.totalOrders}</p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8]">
                  <p className="text-xs text-[#78716C]">Inventory Valuation</p>
                  <p className="mt-1 font-bold text-[#292524]">
                    {formatCurrency(overview.totalInventoryValue)}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8]">
                  <p className="text-xs text-[#78716C]">Wages Paid</p>
                  <p className="mt-1 font-bold text-[#52796F]">
                    {formatCurrency(overview.totalPayments)}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8]">
                  <p className="text-xs text-[#78716C]">Pending Wages</p>
                  <p className="mt-1 font-bold text-[#D97706]">
                    {formatCurrency(overview.pendingArtisanPayments)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h4 className="text-sm font-semibold text-[#292524] mb-2">
                  Monthly Revenue Summary
                </h4>
                <div className="border border-[#E3D8C8] rounded-2xl overflow-hidden bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F0E9DC] text-[#78716C] border-b border-[#E3D8C8]">
                      <tr>
                        <th className="px-4 py-2.5">Month</th>
                        <th className="px-4 py-2.5 text-right">Orders</th>
                        <th className="px-4 py-2.5 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3D8C8]">
                      {(sales?.monthlySales || []).map((row) => (
                        <tr key={row.month}>
                          <td className="px-4 py-2.5 font-medium text-[#292524]">{row.month}</td>
                          <td className="px-4 py-2.5 text-right text-[#78716C]">
                            {row.orderCount}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#292524]">
                            {formatCurrency(row.totalSales)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[#292524] mb-2">
                  Quality & Production Summary
                </h4>
                <div className="border border-[#E3D8C8] rounded-2xl overflow-hidden bg-white">
                  <div className="sm:hidden divide-y divide-[#E3D8C8]">
                    {(production?.productionProgress || []).map((plan) => (
                      <div key={plan.planNumber} className="p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#292524]">{plan.planNumber}</span>
                          <span className="font-semibold text-[#8B4513]">{plan.status}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[#78716C]">
                          <span className="truncate">{plan.productName}</span>
                          <span className="font-semibold text-[#292524] shrink-0">
                            {plan.completedQuantity}/{plan.plannedQuantity}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F0E9DC] text-[#78716C] border-b border-[#E3D8C8]">
                        <tr>
                          <th className="px-4 py-2.5">Plan #</th>
                          <th className="px-4 py-2.5">Product</th>
                          <th className="px-4 py-2.5 text-right">Progress</th>
                          <th className="px-4 py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3D8C8]">
                        {(production?.productionProgress || []).map((plan) => (
                          <tr key={plan.planNumber}>
                            <td className="px-4 py-2.5 font-medium text-[#292524]">
                              {plan.planNumber}
                            </td>
                            <td className="px-4 py-2.5 text-[#78716C]">{plan.productName}</td>
                            <td className="px-4 py-2.5 text-right text-[#292524]">
                              {plan.completedQuantity}/{plan.plannedQuantity}
                            </td>
                            <td className="px-4 py-2.5 text-right font-medium text-[#8B4513]">
                              {plan.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
