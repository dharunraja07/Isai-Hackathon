import { AlertCircle, Download, FileBarChart2, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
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
  const [overview, setOverview] = useState(null);
  const [sales, setSales] = useState(null);
  const [production, setProduction] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [generatedAt] = useState(() => new Date().toLocaleString('en-IN'));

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
      'artisan-erp-inventory-report.csv',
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
      'artisan-erp-payments-report.csv',
      ['Payment #', 'Artisan', 'Type', 'Amount (INR)', 'Status'],
      payments.map((p) => [
        p.paymentNumber,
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
        <Loader label="Generating operational reports..." />
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-xl p-6 flex items-center gap-2 text-sm text-[#EF4444]">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
            <div className="flex items-center gap-2.5">
              <FileBarChart2 className="w-5 h-5 text-[#2563EB]" />
              <div>
                <h2 className="text-base font-semibold text-[#111827]">
                  ArtisanERP Operational Summary
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Print or save as PDF, or export raw CSV datasets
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

          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-[#111827]">
                  ArtisanERP Cluster Performance Report
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Generated on {generatedAt}
                </p>
              </div>
              <span className="text-xs font-medium text-[#2563EB]">
                Live Database Aggregation
              </span>
            </div>

            {overview && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
                  <p className="text-xs text-[#6B7280]">Total Orders</p>
                  <p className="mt-1 font-bold text-[#111827]">{overview.totalOrders}</p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
                  <p className="text-xs text-[#6B7280]">Inventory Valuation</p>
                  <p className="mt-1 font-bold text-[#111827]">
                    {formatCurrency(overview.totalInventoryValue)}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
                  <p className="text-xs text-[#6B7280]">Wages Paid</p>
                  <p className="mt-1 font-bold text-[#22C55E]">
                    {formatCurrency(overview.totalPayments)}
                  </p>
                </div>
                <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100">
                  <p className="text-xs text-[#6B7280]">Pending Wages</p>
                  <p className="mt-1 font-bold text-[#F59E0B]">
                    {formatCurrency(overview.pendingArtisanPayments)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h4 className="text-sm font-semibold text-[#111827] mb-2">
                  Monthly Sales Summary
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-2.5">Month</th>
                        <th className="px-4 py-2.5 text-right">Orders</th>
                        <th className="px-4 py-2.5 text-right">Total Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(sales?.monthlySales || []).map((row) => (
                        <tr key={row.month}>
                          <td className="px-4 py-2.5 font-medium text-[#111827]">{row.month}</td>
                          <td className="px-4 py-2.5 text-right text-[#6B7280]">
                            {row.orderCount}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#111827]">
                            {formatCurrency(row.totalSales)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[#111827] mb-2">
                  Quality & Production Summary
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-2.5">Plan #</th>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5 text-right">Progress</th>
                        <th className="px-4 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(production?.productionProgress || []).map((plan) => (
                        <tr key={plan.planNumber}>
                          <td className="px-4 py-2.5 font-medium text-[#111827]">
                            {plan.planNumber}
                          </td>
                          <td className="px-4 py-2.5 text-[#6B7280]">{plan.productName}</td>
                          <td className="px-4 py-2.5 text-right">
                            {plan.completedQuantity}/{plan.plannedQuantity}
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium">{plan.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
