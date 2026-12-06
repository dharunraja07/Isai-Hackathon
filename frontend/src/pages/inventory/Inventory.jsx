import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  Boxes,
  History,
  IndianRupee,
  Pencil,
  Plus,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';

const EMPTY_MATERIAL = {
  name: '',
  category: '',
  unit: 'kg',
  availableStock: '0',
  minimumStock: '0',
  unitCost: '0',
};

const MOVEMENT_BADGE = {
  IN: 'bg-emerald-50 text-[#22C55E]',
  OUT: 'bg-red-50 text-[#EF4444]',
  ADJUSTMENT: 'bg-amber-50 text-[#F59E0B]',
};

export default function Inventory() {
  const [activeTab, setActiveTab] = useState('materials');

  const [materials, setMaterials] = useState([]);
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState({
    totalMaterials: 0,
    lowStockCount: 0,
    totalInventoryValue: 0,
  });
  const [matPagination, setMatPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [matPage, setMatPage] = useState(1);
  const [matLoading, setMatLoading] = useState(true);
  const [matError, setMatError] = useState('');

  const [movements, setMovements] = useState([]);
  const [movPagination, setMovPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [movTypeFilter, setMovTypeFilter] = useState('');
  const [movPage, setMovPage] = useState(1);
  const [movLoading, setMovLoading] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [formData, setFormData] = useState(EMPTY_MATERIAL);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustType, setAdjustType] = useState('IN');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  useEffect(() => {
    let ignore = false;
    api
      .get('/materials', {
        params: {
          page: matPage,
          limit: 10,
          search: search.trim() || undefined,
          category: categoryFilter || undefined,
          lowStock: lowStockOnly ? 'true' : undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setMaterials(res.data?.data?.materials || []);
        setCategories(res.data?.data?.categories || []);
        setSummary(
          res.data?.data?.summary || {
            totalMaterials: 0,
            lowStockCount: 0,
            totalInventoryValue: 0,
          }
        );
        setMatPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setMatError('');
      })
      .catch((err) => {
        if (ignore) return;
        setMatError(err.response?.data?.message || 'Failed to load materials.');
      })
      .finally(() => {
        if (!ignore) setMatLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [matPage, search, categoryFilter, lowStockOnly, reloadKey]);

  useEffect(() => {
    if (activeTab !== 'movements') return;
    let ignore = false;
    api
      .get('/stock-movements', {
        params: {
          page: movPage,
          limit: 15,
          movementType: movTypeFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setMovements(res.data?.data?.movements || []);
        setMovPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setMovLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [activeTab, movPage, movTypeFilter, reloadKey]);

  const triggerReload = useCallback(() => {
    setMatLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  function openCreateModal() {
    setEditingMaterial(null);
    setFormData(EMPTY_MATERIAL);
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(material) {
    setEditingMaterial(material);
    setFormData({
      name: material.name || '',
      category: material.category || '',
      unit: material.unit || 'kg',
      availableStock: String(material.availableStock ?? 0),
      minimumStock: String(material.minimumStock ?? 0),
      unitCost: String(material.unitCost ?? 0),
    });
    setFormError('');
    setFormOpen(true);
  }

  async function handleSaveMaterial(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...formData,
        availableStock: Number(formData.availableStock),
        minimumStock: Number(formData.minimumStock),
        unitCost: Number(formData.unitCost),
      };

      if (editingMaterial) {
        await api.put(`/materials/${editingMaterial._id}`, payload);
        setFeedback({ type: 'success', text: 'Raw material updated successfully.' });
      } else {
        await api.post('/materials', payload);
        setFeedback({ type: 'success', text: 'Raw material added successfully.' });
      }
      setFormOpen(false);
      triggerReload();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save material.');
    } finally {
      setSaving(false);
    }
  }

  function openAdjustModal(material) {
    setAdjustTarget(material);
    setAdjustType('IN');
    setAdjustQty('');
    setAdjustReason('');
    setAdjustError('');
  }

  async function handleAdjustSubmit(e) {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjustError('');
    setAdjusting(true);
    try {
      await api.post(`/materials/${adjustTarget._id}/adjust`, {
        movementType: adjustType,
        quantity: Number(adjustQty),
        newStock: adjustType === 'ADJUSTMENT' ? Number(adjustQty) : undefined,
        reason: adjustReason.trim() || 'Manual stock adjustment',
      });
      setFeedback({
        type: 'success',
        text: `Updated stock for "${adjustTarget.name}".`,
      });
      setAdjustTarget(null);
      triggerReload();
    } catch (err) {
      setAdjustError(err.response?.data?.message || 'Unable to adjust stock.');
    } finally {
      setAdjusting(false);
    }
  }

  return (
    <MainLayout title="Inventory">
      <div className="space-y-5">
        {feedback.text && (
          <div
            className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between ${
              feedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-[#EF4444]'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback({ type: '', text: '' })}
              className="text-xs font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Total Raw Materials</span>
              <Boxes className="w-4 h-4 text-[#2563EB]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{summary.totalMaterials}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab('materials');
              setLowStockOnly((prev) => !prev);
              setMatPage(1);
            }}
            className={`text-left bg-white border rounded-xl p-5 shadow-sm transition cursor-pointer ${
              lowStockOnly ? 'border-[#F59E0B] ring-2 ring-amber-200' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Low-Stock Alerts</span>
              <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">{summary.lowStockCount}</p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              {lowStockOnly ? 'Showing low-stock only (click to reset)' : 'Click to filter'}
            </p>
          </button>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-medium text-[#6B7280]">
              <span>Total Inventory Value</span>
              <IndianRupee className="w-4 h-4 text-[#22C55E]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#111827]">
              {formatCurrency(summary.totalInventoryValue)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('materials')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'materials'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <Boxes className="w-4 h-4" />
            Raw Materials
          </button>
          <button
            type="button"
            onClick={() => {
              setMovLoading(true);
              setActiveTab('movements');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'movements'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <History className="w-4 h-4" />
            Stock Movements
          </button>
        </div>

        {activeTab === 'materials' ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                <SearchBar
                  value={search}
                  onChange={(val) => {
                    setSearch(val);
                    setMatPage(1);
                  }}
                  placeholder="Search raw materials..."
                  className="sm:w-72"
                />
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setMatPage(1);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-2 text-sm text-[#111827] cursor-pointer px-1">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => {
                      setLowStockOnly(e.target.checked);
                      setMatPage(1);
                    }}
                    className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  Low Stock Only
                </label>
              </div>

              <Button onClick={openCreateModal} className="w-full lg:w-auto">
                <Plus className="w-4 h-4" />
                Add Material
              </Button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {matLoading ? (
                <Loader label="Loading raw materials..." />
              ) : matError ? (
                <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
                  <AlertCircle className="w-4 h-4" />
                  <span>{matError}</span>
                </div>
              ) : materials.length === 0 ? (
                <div className="p-12 text-center">
                  <Boxes className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="mt-3 text-sm font-medium text-[#111827]">No raw materials found</p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Add cotton, thread, dyes, zippers, or packaging supplies to track stock.
                  </p>
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100">
                    {materials.map((m) => {
                      const isLow = m.availableStock <= m.minimumStock;
                      return (
                        <div key={m._id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#111827] truncate">{m.name}</p>
                              <p className="text-xs text-[#6B7280]">{m.category}</p>
                            </div>
                            {isLow && (
                              <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-[#F59E0B] shrink-0">
                                Low Stock
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                            <div>
                              <p className="text-[#6B7280]">Available</p>
                              <p className="font-semibold text-[#111827]">
                                {m.availableStock} {m.unit}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#6B7280]">Min Stock</p>
                              <p className="font-medium text-[#111827]">
                                {m.minimumStock} {m.unit}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#6B7280]">Value</p>
                              <p className="font-semibold text-[#111827]">
                                {formatCurrency(m.availableStock * m.unitCost)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              className="flex-1"
                              onClick={() => openAdjustModal(m)}
                            >
                              <ArrowDownUp className="w-3.5 h-3.5 text-[#2563EB]" />
                              Adjust Stock
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openEditModal(m)}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                          <th className="px-6 py-3">Material</th>
                          <th className="px-6 py-3">Category</th>
                          <th className="px-6 py-3">Available Stock</th>
                          <th className="px-6 py-3">Min. Stock</th>
                          <th className="px-6 py-3">Unit Cost</th>
                          <th className="px-6 py-3">Stock Value</th>
                          <th className="px-6 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {materials.map((m) => {
                          const isLow = m.availableStock <= m.minimumStock;
                          return (
                            <tr key={m._id} className="hover:bg-slate-50/60">
                              <td className="px-6 py-3.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-[#111827]">{m.name}</span>
                                  {isLow && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-[#F59E0B]">
                                      Low
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-6 py-3.5 text-[#6B7280]">{m.category}</td>
                              <td className="px-6 py-3.5 font-semibold text-[#111827]">
                                {m.availableStock} {m.unit}
                              </td>
                              <td className="px-6 py-3.5 text-[#6B7280]">
                                {m.minimumStock} {m.unit}
                              </td>
                              <td className="px-6 py-3.5 text-[#6B7280]">
                                {formatCurrency(m.unitCost)}
                              </td>
                              <td className="px-6 py-3.5 font-medium text-[#111827]">
                                {formatCurrency(m.availableStock * m.unitCost)}
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openAdjustModal(m)}
                                    className="p-1.5 rounded-lg text-[#6B7280] hover:bg-blue-50 hover:text-[#2563EB] cursor-pointer"
                                    title="Adjust stock"
                                  >
                                    <ArrowDownUp className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(m)}
                                    className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#111827] cursor-pointer"
                                    title="Edit material"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {matPagination.totalPages > 1 && (
                <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#6B7280]">
                  <span>
                    Page {matPagination.page} of {matPagination.totalPages} ({matPagination.total}{' '}
                    total)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={matPage <= 1}
                      onClick={() => setMatPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={matPage >= matPagination.totalPages}
                      onClick={() => setMatPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm font-medium text-[#111827]">Stock Movement Ledger</p>
              <select
                value={movTypeFilter}
                onChange={(e) => {
                  setMovLoading(true);
                  setMovTypeFilter(e.target.value);
                  setMovPage(1);
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">All Movement Types</option>
                <option value="IN">IN</option>
                <option value="OUT">OUT</option>
                <option value="ADJUSTMENT">ADJUSTMENT</option>
              </select>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {movLoading ? (
                <Loader label="Loading stock movements..." />
              ) : movements.length === 0 ? (
                <div className="p-12 text-center text-sm text-[#6B7280]">
                  No stock movements recorded yet.
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100">
                    {movements.map((mov) => (
                      <div key={mov._id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#111827] text-sm">
                              {mov.material?.name || '—'}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              {formatDate(mov.createdAt)}
                              {mov.referenceId ? ` • ${mov.referenceId}` : ''}
                            </p>
                          </div>
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                              MOVEMENT_BADGE[mov.movementType] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {mov.movementType}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs bg-slate-50 rounded-lg p-2.5">
                          <span className="font-semibold text-[#111827]">
                            {mov.quantity} {mov.material?.unit || ''}
                          </span>
                          <span className="text-[#6B7280]">
                            Stock: {mov.previousStock} → {mov.newStock}
                          </span>
                        </div>
                        <p className="text-xs text-[#6B7280]">{mov.reason}</p>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                          <th className="px-6 py-3">Date</th>
                          <th className="px-6 py-3">Material</th>
                          <th className="px-6 py-3">Type</th>
                          <th className="px-6 py-3">Qty</th>
                          <th className="px-6 py-3">Stock Change</th>
                          <th className="px-6 py-3">Reference</th>
                          <th className="px-6 py-3">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {movements.map((mov) => (
                          <tr key={mov._id} className="hover:bg-slate-50/60">
                            <td className="px-6 py-3.5 text-xs text-[#6B7280]">
                              {formatDate(mov.createdAt)}
                            </td>
                            <td className="px-6 py-3.5 font-medium text-[#111827]">
                              {mov.material?.name || '—'}
                            </td>
                            <td className="px-6 py-3.5">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  MOVEMENT_BADGE[mov.movementType] || 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {mov.movementType}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 font-semibold text-[#111827]">
                              {mov.quantity} {mov.material?.unit || ''}
                            </td>
                            <td className="px-6 py-3.5 text-xs text-[#6B7280]">
                              {mov.previousStock} → {mov.newStock}
                            </td>
                            <td className="px-6 py-3.5 text-xs text-[#6B7280]">
                              {mov.referenceId || '—'}
                            </td>
                            <td className="px-6 py-3.5 text-xs text-[#6B7280]">{mov.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {movPagination.totalPages > 1 && (
                <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#6B7280]">
                  <span>
                    Page {movPagination.page} of {movPagination.totalPages} ({movPagination.total}{' '}
                    total)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={movPage <= 1}
                      onClick={() => {
                        setMovLoading(true);
                        setMovPage((p) => p - 1);
                      }}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={movPage >= movPagination.totalPages}
                      onClick={() => {
                        setMovLoading(true);
                        setMovPage((p) => p + 1);
                      }}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingMaterial ? 'Edit Raw Material' : 'Add Raw Material'}
      >
        <form onSubmit={handleSaveMaterial} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Material Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="Organic Cotton Fabric"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">Category *</label>
              <input
                type="text"
                required
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="Fabric / Thread / Hardware"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Unit *</label>
              <input
                type="text"
                required
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="metre / kg / piece"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">Unit Cost (₹) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.unitCost}
                onChange={(e) => setFormData({ ...formData, unitCost: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Available Stock *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.availableStock}
                onChange={(e) => setFormData({ ...formData, availableStock: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">Minimum Stock *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.minimumStock}
                onChange={(e) => setFormData({ ...formData, minimumStock: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingMaterial ? 'Save Changes' : 'Add Material'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.name || ''}`}
        subtitle={`Current stock: ${adjustTarget?.availableStock ?? 0} ${adjustTarget?.unit || ''}`}
        size="sm"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          {adjustError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {adjustError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#111827]">Movement Type</label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value)}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="IN">Stock IN (Add)</option>
              <option value="OUT">Stock OUT (Deduct)</option>
              <option value="ADJUSTMENT">Direct Count (Set New Stock)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">
              {adjustType === 'ADJUSTMENT'
                ? `New Total Stock (${adjustTarget?.unit || ''}) *`
                : `Quantity (${adjustTarget?.unit || ''}) *`}
            </label>
            <input
              type="number"
              min={adjustType === 'ADJUSTMENT' ? '0' : '0.01'}
              step="0.01"
              required
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Reason *</label>
            <input
              type="text"
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="Physical stock audit / wastage / sample use"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={adjusting}>
              Apply Update
            </Button>
          </div>
        </form>
      </Modal>
    </MainLayout>
  );
}
