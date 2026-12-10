
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownUp,
  Boxes,
  History,
  IndianRupee,
  Package,
  Pencil,
  Plus,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import FeedbackBanner from '../../components/common/FeedbackBanner';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import { useSocket } from '../../context/SocketContext';
import api from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { DEFAULT_INVENTORY_IMAGE, getProductImage, handleImageError } from '../../utils/productImages';

const EMPTY_MATERIAL = {
  name: '',
  category: '',
  unit: 'kg',
  availableStock: '0',
  minimumStock: '0',
  unitCost: '0',
};

const MOVEMENT_BADGE = {
  IN: 'bg-[#52796F]/15 text-[#52796F]',
  OUT: 'bg-[#DC2626]/15 text-[#DC2626]',
  ADJUSTMENT: 'bg-[#D97706]/15 text-[#D97706]',
};

export default function Inventory() {
  const socket = useSocket();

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

  const [finishedProducts, setFinishedProducts] = useState([]);
  const [finLoading, setFinLoading] = useState(false);
  const [finSearch, setFinSearch] = useState('');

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
    if (activeTab !== 'finished') return;
    let ignore = false;
    api
      .get('/products', {
        params: {
          limit: 50,
          search: finSearch.trim() || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setFinishedProducts(res.data?.data?.products || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setFinLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [activeTab, finSearch, reloadKey]);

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

  // Real-time inventory refresh through Socket.IO
  useEffect(() => {
    if (!socket) return undefined;

    const handleInventoryUpdated = () => {
      triggerReload();

      if (activeTab === 'finished') {
        setFinLoading(true);
      }

      if (activeTab === 'movements') {
        setMovLoading(true);
      }
    };

    socket.on('inventory:updated', handleInventoryUpdated);

    return () => {
      socket.off('inventory:updated', handleInventoryUpdated);
    };
  }, [socket, triggerReload, activeTab]);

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

  const finishedInventoryValue = finishedProducts.reduce(
    (sum, p) => sum + Number(p.finishedStock || 0) * Number(p.sellingPrice || 0),
    0
  );

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <MainLayout title="Inventory">
      <div className="space-y-5">
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback({ type: '', text: '' })} />

        {/* Inventory KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[#78716C]">Total Raw Materials</p>
              <p className="mt-1 text-2xl font-bold text-[#292524]">{summary.totalMaterials}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#8B4513]/10 text-[#8B4513] flex items-center justify-center">
              <Boxes className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[#78716C]">Low-Stock Alerts</p>
              <p
                className={`mt-1 text-2xl font-bold ${
                  summary.lowStockCount > 0 ? 'text-[#DC2626]' : 'text-[#52796F]'
                }`}
              >
                {summary.lowStockCount}
              </p>
            </div>
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                summary.lowStockCount > 0
                  ? 'bg-[#DC2626]/10 text-[#DC2626]'
                  : 'bg-[#52796F]/10 text-[#52796F]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[#78716C]">
                {activeTab === 'finished' ? 'Finished Goods Value' : 'Raw Material Valuation'}
              </p>
              <p className="mt-1 text-2xl font-bold text-[#292524]">
                {formatCurrency(
                  activeTab === 'finished' ? finishedInventoryValue : summary.totalInventoryValue
                )}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#52796F]/10 text-[#52796F] flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl border border-[#E3D8C8] bg-[#F0E9DC] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('materials')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === 'materials'
                  ? 'bg-[#8B4513] text-white shadow-sm'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              Raw Materials
            </button>
            <button
              type="button"
              onClick={() => {
                setFinLoading(true);
                setActiveTab('finished');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === 'finished'
                  ? 'bg-[#8B4513] text-white shadow-sm'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Finished Products
            </button>
            <button
              type="button"
              onClick={() => {
                setMovLoading(true);
                setActiveTab('movements');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === 'movements'
                  ? 'bg-[#8B4513] text-white shadow-sm'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Stock Movements
            </button>
          </div>

          {activeTab === 'materials' && (
            <Button onClick={openCreateModal} className="w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              Add Raw Material
            </Button>
          )}
        </div>

        {/* Tab 1: Raw Materials */}
        {activeTab === 'materials' && (
          <>
            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                <SearchBar
                  value={search}
                  onChange={(val) => {
                    setSearch(val);
                    setMatPage(1);
                  }}
                  placeholder="Search coconut shells, bamboo, soy wax..."
                  className="sm:w-72"
                />
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setMatPage(1);
                  }}
                  className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-2 text-sm text-[#292524] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => {
                      setLowStockOnly(e.target.checked);
                      setMatPage(1);
                    }}
                    className="rounded border-[#E3D8C8] text-[#8B4513] focus:ring-[#8B4513]"
                  />
                  Low-stock only
                </label>
              </div>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
              {matLoading ? (
                <Loader label="Loading craft raw materials..." />
              ) : matError ? (
                <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
                  <AlertCircle className="w-4 h-4" />
                  <span>{matError}</span>
                </div>
              ) : materials.length === 0 ? (
                <div className="p-12 text-center">
                  <Boxes className="w-10 h-10 text-[#D4A373] mx-auto" />
                  <p className="mt-3 text-sm font-semibold text-[#292524]">No raw materials found</p>
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-[#E3D8C8]">
                    {materials.map((mat) => {
                      const isLow = mat.availableStock <= mat.minimumStock;
                      return (
                        <div key={mat._id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={
                                  !mat.image ||
                                  (mat.sku === 'RM-006' &&
                                    mat.image === '/assets/brand/gift-hampers.webp')
                                    ? DEFAULT_INVENTORY_IMAGE
                                    : mat.image
                                }
                                alt={mat.name}
                                onError={handleImageError(DEFAULT_INVENTORY_IMAGE)}
                                className="w-10 h-10 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-[#292524] truncate">{mat.name}</p>
                                <p className="text-xs text-[#78716C] truncate">
                                  {mat.sku ? `${mat.sku} · ` : ''}
                                  {mat.category}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                                isLow
                                  ? 'bg-[#DC2626]/15 text-[#DC2626]'
                                  : 'bg-[#52796F]/15 text-[#52796F]'
                              }`}
                            >
                              {isLow ? 'Low Stock' : 'Healthy'}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs bg-[#F0E9DC]/70 border border-[#E3D8C8] p-2.5 rounded-xl">
                            <div>
                              <p className="text-[#78716C]">Available</p>
                              <p className="font-bold text-[#292524]">
                                {mat.availableStock} {mat.unit}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#78716C]">Minimum</p>
                              <p className="font-semibold text-[#292524]">
                                {mat.minimumStock} {mat.unit}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#78716C]">Unit Cost</p>
                              <p className="font-semibold text-[#292524]">
                                {formatCurrency(mat.unitCost)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openAdjustModal(mat)}
                            >
                              <ArrowDownUp className="w-3.5 h-3.5" />
                              Adjust Stock
                            </Button>
                            <button
                              type="button"
                              onClick={() => openEditModal(mat)}
                              className="p-2 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                        <tr>
                          <th className="px-4 py-3">Material & SKU</th>
                          <th className="px-4 py-3">Category & Supplier</th>
                          <th className="px-4 py-3">Available Stock</th>
                          <th className="px-4 py-3">Minimum Level</th>
                          <th className="px-4 py-3">Unit Cost</th>
                          <th className="px-4 py-3">Valuation</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3D8C8]">
                        {materials.map((mat) => {
                          const isLow = mat.availableStock <= mat.minimumStock;
                          return (
                            <tr key={mat._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={
                                      !mat.image ||
                                      (mat.sku === 'RM-006' &&
                                        mat.image === '/assets/brand/gift-hampers.webp')
                                        ? DEFAULT_INVENTORY_IMAGE
                                        : mat.image
                                    }
                                    alt={mat.name}
                                    onError={handleImageError(DEFAULT_INVENTORY_IMAGE)}
                                    className="w-10 h-10 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                                  />
                                  <div>
                                    <p className="font-semibold text-[#292524]">{mat.name}</p>
                                    <p className="text-xs font-mono text-[#78716C]">
                                      {mat.sku || 'RM-ITEM'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <p className="text-[#292524]">{mat.category}</p>
                                <p className="text-xs text-[#78716C]">
                                  {mat.supplier?.name || 'Local Cluster Supplier'}
                                </p>
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#292524]">
                                {mat.availableStock} {mat.unit}
                              </td>
                              <td className="px-4 py-3 text-[#78716C]">
                                {mat.minimumStock} {mat.unit}
                              </td>
                              <td className="px-4 py-3 text-[#292524]">
                                {formatCurrency(mat.unitCost)}
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#292524]">
                                {formatCurrency(mat.availableStock * mat.unitCost)}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                    isLow
                                      ? 'bg-[#DC2626]/15 text-[#DC2626]'
                                      : 'bg-[#52796F]/15 text-[#52796F]'
                                  }`}
                                >
                                  {isLow ? 'Low Stock' : 'In Stock'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => openAdjustModal(mat)}
                                  >
                                    <ArrowDownUp className="w-3.5 h-3.5" />
                                    Adjust
                                  </Button>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(mat)}
                                    className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                                    title="Edit Material"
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
                <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
                  <span>
                    Page {matPagination.page} of {matPagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={matPage <= 1}
                      onClick={() => {
                        setMatLoading(true);
                        setMatPage((p) => p - 1);
                      }}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={matPage >= matPagination.totalPages}
                      onClick={() => {
                        setMatLoading(true);
                        setMatPage((p) => p + 1);
                      }}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Tab 2: Finished Products Stock */}
        {activeTab === 'finished' && (
          <div className="space-y-4">
            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <SearchBar
                value={finSearch}
                onChange={setFinSearch}
                placeholder="Search finished Kottravai products or SKU..."
                className="sm:w-80"
              />
              <span className="text-xs text-[#78716C]">
                Showing ready-to-dispatch handcrafted inventory ({finishedProducts.length} SKUs)
              </span>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
              {finLoading ? (
                <Loader label="Loading finished goods inventory..." />
              ) : (
                <>
                  <div className="md:hidden divide-y divide-[#E3D8C8]">
                    {finishedProducts.map((prod) => {
                      const qty = Number(prod.finishedStock || 0);
                      return (
                        <div key={prod._id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-center gap-3 min-w-0">
                              <img
                                src={getProductImage(prod, DEFAULT_INVENTORY_IMAGE)}
                                alt={prod.name}
                                onError={handleImageError(DEFAULT_INVENTORY_IMAGE)}
                                className="w-12 h-12 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="font-semibold text-sm text-[#292524] truncate">
                                  {prod.name}
                                </p>
                                <p className="text-xs text-[#78716C] truncate">
                                  {prod.sku ? `${prod.sku} · ` : ''}
                                  {prod.category}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                                qty <= 5
                                  ? 'bg-[#D97706]/15 text-[#D97706]'
                                  : 'bg-[#52796F]/15 text-[#52796F]'
                              }`}
                            >
                              {qty <= 5 ? 'Reorder' : 'Ready'}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] p-2.5 text-xs">
                            <div>
                              <p className="text-[#78716C]">Stock</p>
                              <p className="font-bold text-[#292524]">
                                {qty} {prod.unit}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#78716C]">Price</p>
                              <p className="font-semibold text-[#292524]">
                                {formatCurrency(prod.sellingPrice)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[#78716C]">Value</p>
                              <p className="font-bold text-[#8B4513]">
                                {formatCurrency(qty * prod.sellingPrice)}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                        <tr>
                          <th className="px-4 py-3">Finished Product</th>
                          <th className="px-4 py-3">SKU</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Available Stock</th>
                          <th className="px-4 py-3">Unit Price</th>
                          <th className="px-4 py-3">Stock Value</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3D8C8]">
                        {finishedProducts.map((prod) => {
                          const qty = Number(prod.finishedStock || 0);
                          return (
                            <tr key={prod._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={getProductImage(prod, DEFAULT_INVENTORY_IMAGE)}
                                    alt={prod.name}
                                    onError={handleImageError(DEFAULT_INVENTORY_IMAGE)}
                                    className="w-10 h-10 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                                  />
                                  <span className="font-semibold text-[#292524]">{prod.name}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-xs font-mono text-[#78716C]">
                                {prod.sku || '—'}
                              </td>
                              <td className="px-4 py-3 text-[#78716C]">{prod.category}</td>
                              <td className="px-4 py-3 font-semibold text-[#292524]">
                                {qty} {prod.unit}
                              </td>
                              <td className="px-4 py-3 text-[#292524]">
                                {formatCurrency(prod.sellingPrice)}
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#292524]">
                                {formatCurrency(qty * prod.sellingPrice)}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                    qty <= 5
                                      ? 'bg-[#D97706]/15 text-[#D97706]'
                                      : 'bg-[#52796F]/15 text-[#52796F]'
                                  }`}
                                >
                                  {qty <= 5 ? 'Reorder Batch' : 'Ready for Dispatch'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Stock Movements */}
        {activeTab === 'movements' && (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[#E3D8C8] flex items-center justify-between">
              <p className="text-sm font-semibold text-[#292524]">Material Movement Audit Log</p>
              <select
                value={movTypeFilter}
                onChange={(e) => {
                  setMovLoading(true);
                  setMovTypeFilter(e.target.value);
                  setMovPage(1);
                }}
                className="px-3 py-1.5 rounded-xl border border-[#E3D8C8] bg-white text-xs text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
              >
                <option value="">All Movements</option>
                <option value="IN">IN (Receipts)</option>
                <option value="OUT">OUT (Consumption)</option>
                <option value="ADJUSTMENT">ADJUSTMENT</option>
              </select>
            </div>
            {movLoading ? (
              <Loader label="Loading stock movements..." />
            ) : (
              <>
                <div className="md:hidden divide-y divide-[#E3D8C8]">
                  {movements.map((mv) => (
                    <div key={mv._id} className="p-4 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm text-[#292524] truncate">
                            {mv.material?.name || 'Material'}
                          </p>
                          <p className="text-xs text-[#78716C]">
                            {formatDate(mv.createdAt)} · {mv.recordedBy?.name || 'System'}
                          </p>
                        </div>
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                            MOVEMENT_BADGE[mv.movementType] || 'bg-[#F0E9DC] text-[#78716C]'
                          }`}
                        >
                          {mv.movementType}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-[#78716C] truncate pr-2">{mv.reason}</span>
                        <span className="font-bold text-[#292524] shrink-0">
                          {mv.quantity} {mv.material?.unit || ''}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                      <tr>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3">Material</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Quantity</th>
                        <th className="px-4 py-3">Reason</th>
                        <th className="px-4 py-3">Recorded By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3D8C8]">
                      {movements.map((mv) => (
                        <tr key={mv._id} className="hover:bg-[#F0E9DC]/40">
                          <td className="px-4 py-3 text-xs text-[#78716C]">
                            {formatDate(mv.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#292524]">
                            {mv.material?.name || 'Material'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                MOVEMENT_BADGE[mv.movementType] || 'bg-[#F0E9DC] text-[#78716C]'
                              }`}
                            >
                              {mv.movementType}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-[#292524]">
                            {mv.quantity} {mv.material?.unit || ''}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#78716C]">{mv.reason}</td>
                          <td className="px-4 py-3 text-xs text-[#78716C]">
                            {mv.recordedBy?.name || 'System'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {movPagination.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
                <span>
                  Page {movPagination.page} of {movPagination.totalPages}
                </span>
                <div className="flex gap-2">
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
        )}
      </div>

      {/* Add / Edit Material Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingMaterial ? 'Edit Raw Material' : 'Add Raw Material'}
      >
        <form onSubmit={handleSaveMaterial} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Material Name
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Seasoned Coconut Shells"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Category</label>
              <input
                type="text"
                required
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder="Natural Shells / Fibers / Wax"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Unit</label>
              <input
                type="text"
                required
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                placeholder="kg / pieces / litres"
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Unit Cost (INR)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.unitCost}
                onChange={(e) => setFormData({ ...formData, unitCost: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Available Stock
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                disabled={Boolean(editingMaterial)}
                value={formData.availableStock}
                onChange={(e) => setFormData({ ...formData, availableStock: e.target.value })}
                className={`${inputClass} ${editingMaterial ? 'bg-[#F0E9DC] cursor-not-allowed' : ''}`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Minimum Stock Alert Level
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.minimumStock}
                onChange={(e) => setFormData({ ...formData, minimumStock: e.target.value })}
                className={inputClass}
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

      {/* Adjust Stock Modal */}
      <Modal
        isOpen={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock: ${adjustTarget?.name || ''}`}
        size="sm"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          {adjustError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {adjustError}
            </div>
          )}
          <div className="p-3 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] text-xs text-[#292524]">
            Current Stock:{' '}
            <strong>
              {adjustTarget?.availableStock} {adjustTarget?.unit}
            </strong>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">
              Adjustment Type
            </label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value)}
              className={inputClass}
            >
              <option value="IN">Stock IN (Add)</option>
              <option value="OUT">Stock OUT (Deduct)</option>
              <option value="ADJUSTMENT">Set Exact Balance</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">
              {adjustType === 'ADJUSTMENT' ? 'New Exact Stock' : 'Quantity'}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Reason</label>
            <input
              type="text"
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="e.g. Pollachi coconut shell delivery"
              className={inputClass}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={adjusting}>
              Confirm Adjustment
            </Button>
          </div>
        </form>
      </Modal>
    </MainLayout>
  );
}
