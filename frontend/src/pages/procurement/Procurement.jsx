
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Eye,
  PackageCheck,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';

const PO_STATUSES = ['Pending', 'Ordered', 'Partially Received', 'Received', 'Cancelled'];

const PO_BADGE = {
  Pending: 'bg-[#F0E9DC] text-[#78716C]',
  Ordered: 'bg-[#8B4513]/15 text-[#8B4513]',
  'Partially Received': 'bg-[#D97706]/15 text-[#D97706]',
  Received: 'bg-[#52796F]/15 text-[#52796F]',
  Cancelled: 'bg-[#DC2626]/15 text-[#DC2626]',
};

const EMPTY_SUPPLIER = {
  name: '',
  phone: '',
  email: '',
  address: '',
};

function createEmptyPoForm(preselectedMaterial = null) {
  const delivery = new Date();
  delivery.setDate(delivery.getDate() + 7);
  return {
    supplier: preselectedMaterial?.supplier?._id || preselectedMaterial?.supplier || '',
    expectedDeliveryDate: toInputDate(delivery),
    notes: preselectedMaterial ? `Replenish low-stock material: ${preselectedMaterial.name}` : '',
    items: [
      preselectedMaterial
        ? {
            material: preselectedMaterial._id,
            quantity: Math.max(
              10,
              Math.ceil((preselectedMaterial.minimumStock || 20) * 2 - (preselectedMaterial.availableStock || 0))
            ),
            unitCost: String(preselectedMaterial.unitCost || ''),
          }
        : { material: '', quantity: 1, unitCost: '' },
    ],
  };
}

export default function Procurement() {
  const [activeTab, setActiveTab] = useState('purchaseOrders');

  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [poPagination, setPoPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [poSearch, setPoSearch] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState('');
  const [poPage, setPoPage] = useState(1);
  const [poLoading, setPoLoading] = useState(true);
  const [poError, setPoError] = useState('');

  const [suppliers, setSuppliers] = useState([]);
  const [supPagination, setSupPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [supSearch, setSupSearch] = useState('');
  const [supPage, setSupPage] = useState(1);
  const [supLoading, setSupLoading] = useState(false);

  const [allSuppliers, setAllSuppliers] = useState([]);
  const [allMaterials, setAllMaterials] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [poFormOpen, setPoFormOpen] = useState(false);
  const [poFormData, setPoFormData] = useState(() => createEmptyPoForm());
  const [poSaving, setPoSaving] = useState(false);
  const [poFormError, setPoFormError] = useState('');

  const [receiveTarget, setReceiveTarget] = useState(null);
  const [receiveLines, setReceiveLines] = useState([]);
  const [receiving, setReceiving] = useState(false);
  const [receiveError, setReceiveError] = useState('');

  const [supFormOpen, setSupFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supFormData, setSupFormData] = useState(EMPTY_SUPPLIER);
  const [supSaving, setSupSaving] = useState(false);
  const [supFormError, setSupFormError] = useState('');

  const [supDetailOpen, setSupDetailOpen] = useState(false);
  const [supDetailLoading, setSupDetailLoading] = useState(false);
  const [supDetails, setSupDetails] = useState(null);

  // Added for supplier deletion
  const [deleteSupplierTarget, setDeleteSupplierTarget] = useState(null);
  const [supplierDeleting, setSupplierDeleting] = useState(false);

  useEffect(() => {
    let ignore = false;
    api
      .get('/purchase-orders', {
        params: {
          page: poPage,
          limit: 10,
          search: poSearch.trim() || undefined,
          status: poStatusFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setPurchaseOrders(res.data?.data?.purchaseOrders || []);
        setPoPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setPoError('');
      })
      .catch((err) => {
        if (ignore) return;
        setPoError(err.response?.data?.message || 'Failed to load purchase orders.');
      })
      .finally(() => {
        if (!ignore) setPoLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [poPage, poSearch, poStatusFilter, reloadKey]);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get('/suppliers', { params: { limit: 100 } }),
      api.get('/materials', { params: { limit: 100 } }),
    ])
      .then(([supRes, matRes]) => {
        if (ignore) return;
        setAllSuppliers(supRes.data?.data?.suppliers || []);
        setAllMaterials(matRes.data?.data?.materials || []);
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (activeTab !== 'suppliers') return;
    let ignore = false;
    api
      .get('/suppliers', {
        params: {
          page: supPage,
          limit: 10,
          search: supSearch.trim() || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setSuppliers(res.data?.data?.suppliers || []);
        setSupPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
      })
      .catch(() => {})
      .finally(() => {
        if (!ignore) setSupLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [activeTab, supPage, supSearch, reloadKey]);

  const triggerReload = useCallback(() => {
    setPoLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  const materialMap = new Map(allMaterials.map((m) => [m._id, m]));
  const lowStockRequests = allMaterials.filter(
    (m) => Number(m.availableStock || 0) <= Number(m.minimumStock || 0)
  );

  function openNewPo(preselectedMat = null) {
    setPoFormData(createEmptyPoForm(preselectedMat));
    setPoFormError('');
    setPoFormOpen(true);
  }

  function updatePoItem(index, field, value) {
    setPoFormData((prev) => {
      const updated = prev.items.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'material') {
          const mat = materialMap.get(value);
          return {
            ...item,
            material: value,
            unitCost: mat ? String(mat.unitCost) : item.unitCost,
          };
        }
        return { ...item, [field]: value };
      });
      return { ...prev, items: updated };
    });
  }

  async function handleCreatePo(e) {
    e.preventDefault();
    setPoFormError('');
    setPoSaving(true);
    try {
      await api.post('/purchase-orders', {
        supplier: poFormData.supplier,
        expectedDeliveryDate: poFormData.expectedDeliveryDate,
        notes: poFormData.notes,
        items: poFormData.items.map((item) => ({
          material: item.material,
          quantity: Number(item.quantity),
          unitCost: item.unitCost !== '' ? Number(item.unitCost) : undefined,
        })),
      });
      setFeedback({ type: 'success', text: 'Purchase order created successfully.' });
      setPoFormOpen(false);
      setPoFormData(createEmptyPoForm());
      triggerReload();
    } catch (err) {
      setPoFormError(err.response?.data?.message || 'Failed to create purchase order.');
    } finally {
      setPoSaving(false);
    }
  }

  function openReceiveModal(po) {
    setReceiveTarget(po);
    setReceiveError('');
    setReceiveLines(
      po.items
        .map((item) => {
          const remaining = Number((item.quantity - item.receivedQuantity).toFixed(3));
          return {
            material: item.material,
            materialName: item.materialName,
            unit: item.unit,
            ordered: item.quantity,
            alreadyReceived: item.receivedQuantity,
            remaining,
            receiveQuantity: remaining > 0 ? String(remaining) : '0',
          };
        })
        .filter((line) => line.remaining > 0)
    );
  }

  async function handleReceiveSubmit(e) {
    e.preventDefault();
    if (!receiveTarget) return;
    setReceiveError('');
    setReceiving(true);
    try {
      const itemsToReceive = receiveLines
        .filter((line) => Number(line.receiveQuantity) > 0)
        .map((line) => ({
          material: line.material,
          receiveQuantity: Number(line.receiveQuantity),
        }));

      const res = await api.patch(`/purchase-orders/${receiveTarget._id}/receive`, {
        items: itemsToReceive,
      });

      setFeedback({
        type: 'success',
        text: res.data?.message || 'Materials received and stock updated.',
      });
      setReceiveTarget(null);
      triggerReload();
    } catch (err) {
      setReceiveError(err.response?.data?.message || 'Failed to receive materials.');
    } finally {
      setReceiving(false);
    }
  }

  async function handleSaveSupplier(e) {
    e.preventDefault();
    setSupFormError('');
    setSupSaving(true);
    try {
      if (editingSupplier) {
        await api.put(`/suppliers/${editingSupplier._id}`, supFormData);
        setFeedback({ type: 'success', text: 'Supplier updated successfully.' });
      } else {
        await api.post('/suppliers', supFormData);
        setFeedback({ type: 'success', text: 'Supplier added successfully.' });
      }
      setSupFormOpen(false);
      triggerReload();
    } catch (err) {
      setSupFormError(err.response?.data?.message || 'Failed to save supplier.');
    } finally {
      setSupSaving(false);
    }
  }

  // Added supplier delete handler
  async function handleDeleteSupplier() {
    if (!deleteSupplierTarget) return;

    setSupplierDeleting(true);

    try {
      await api.delete(`/suppliers/${deleteSupplierTarget._id}`);

      setFeedback({
        type: 'success',
        text: 'Supplier deleted successfully.',
      });

      setDeleteSupplierTarget(null);
      triggerReload();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to delete supplier.',
      });
    } finally {
      setSupplierDeleting(false);
    }
  }

  async function openSupplierDetails(supplier) {
    setSupDetailOpen(true);
    setSupDetailLoading(true);
    setSupDetails({ supplier, purchaseOrders: [] });
    try {
      const res = await api.get(`/suppliers/${supplier._id}`);
      setSupDetails(res.data?.data || { supplier, purchaseOrders: [] });
    } catch {
      // Keep supplier summary visible
    } finally {
      setSupDetailLoading(false);
    }
  }

  const estimatedPoTotal = poFormData.items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0),
    0
  );

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  return (
    <MainLayout title="Procurement">
      <div className="space-y-5">
        {feedback.text && (
          <div
            className={`px-4 py-3 rounded-2xl border text-sm flex items-center justify-between ${
              feedback.type === 'error'
                ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626]'
                : 'bg-[#52796F]/10 border-[#52796F]/30 text-[#52796F]'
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

        {/* Automated Material Purchase Requests from Low-Stock Items */}
        {lowStockRequests.length > 0 && (
          <div className="bg-[#FFFCF5] border border-[#D4A373] rounded-2xl p-4 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-[#D97706]" />
              <h3 className="text-sm font-semibold text-[#292524]">
                Pending Purchase Requests ({lowStockRequests.length} Low-Stock Material
                {lowStockRequests.length > 1 ? 's' : ''})
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {lowStockRequests.map((mat) => (
                <div
                  key={mat._id}
                  className="p-3 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#292524] truncate">{mat.name}</p>
                    <p className="text-[11px] text-[#78716C]">
                      Stock {mat.availableStock} / Min {mat.minimumStock} {mat.unit}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => openNewPo(mat)}>
                    Create PO
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-[#E3D8C8] bg-[#F0E9DC] p-1">
            <button
              type="button"
              onClick={() => setActiveTab('purchaseOrders')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === 'purchaseOrders'
                  ? 'bg-[#8B4513] text-white shadow-sm'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Purchase Orders
            </button>
            <button
              type="button"
              onClick={() => {
                setSupLoading(true);
                setActiveTab('suppliers');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                activeTab === 'suppliers'
                  ? 'bg-[#8B4513] text-white shadow-sm'
                  : 'text-[#78716C] hover:text-[#292524]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Suppliers
            </button>
          </div>

          {activeTab === 'purchaseOrders' ? (
            <Button onClick={() => openNewPo()} className="w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              Create Purchase Order
            </Button>
          ) : (
            <Button
              onClick={() => {
                setEditingSupplier(null);
                setSupFormData(EMPTY_SUPPLIER);
                setSupFormError('');
                setSupFormOpen(true);
              }}
              className="w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              Add Supplier
            </Button>
          )}
        </div>

        {activeTab === 'purchaseOrders' ? (
          <div className="space-y-4">
            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
              <SearchBar
                value={poSearch}
                onChange={(val) => {
                  setPoSearch(val);
                  setPoPage(1);
                }}
                placeholder="Search PO # or supplier..."
                className="sm:w-72"
              />
              <select
                value={poStatusFilter}
                onChange={(e) => {
                  setPoStatusFilter(e.target.value);
                  setPoPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
              >
                <option value="">All Statuses</option>
                {PO_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
              {poLoading ? (
                <Loader label="Loading purchase orders..." />
              ) : poError ? (
                <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
                  <AlertCircle className="w-4 h-4" />
                  <span>{poError}</span>
                </div>
              ) : purchaseOrders.length === 0 ? (
                <div className="p-12 text-center">
                  <ClipboardCheck className="w-10 h-10 text-[#D4A373] mx-auto" />
                  <p className="mt-3 text-sm font-semibold text-[#292524]">No purchase orders found</p>
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-[#E3D8C8]">
                    {purchaseOrders.map((po) => {
                      const canReceive = !['Received', 'Cancelled'].includes(po.status);
                      return (
                        <div key={po._id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-[#292524]">{po.poNumber}</p>
                              <p className="text-xs text-[#78716C] truncate">
                                {po.supplier?.name || 'Supplier'}
                              </p>
                            </div>
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                                PO_BADGE[po.status] || 'bg-[#F0E9DC] text-[#78716C]'
                              }`}
                            >
                              {po.status}
                            </span>
                          </div>
                          <p className="text-xs text-[#292524]">
                            {(po.items || [])
                              .map((it) => `${it.materialName} (${it.quantity} ${it.unit})`)
                              .join(', ')}
                          </p>
                          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] p-2.5 text-xs">
                            <div>
                              <span className="text-[#78716C]">Cost: </span>
                              <strong className="text-[#292524]">
                                {formatCurrency(po.totalCost)}
                              </strong>
                            </div>
                            <span className="text-[#78716C]">
                              Due {formatDate(po.expectedDeliveryDate)}
                            </span>
                          </div>
                          {canReceive && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="w-full"
                              onClick={() => openReceiveModal(po)}
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              Receive Stock
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                        <tr>
                          <th className="px-4 py-3">PO Number</th>
                          <th className="px-4 py-3">Supplier</th>
                          <th className="px-4 py-3">Materials Ordered</th>
                          <th className="px-4 py-3">Cost</th>
                          <th className="px-4 py-3">Delivery Tracking</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3D8C8]">
                        {purchaseOrders.map((po) => {
                          const canReceive = !['Received', 'Cancelled'].includes(po.status);
                          return (
                            <tr key={po._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                              <td className="px-4 py-3 font-semibold text-[#292524]">
                                {po.poNumber}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium text-[#292524]">
                                  {po.supplier?.name || 'Supplier'}
                                </p>
                                <p className="text-xs text-[#78716C]">{po.supplier?.phone || ''}</p>
                              </td>
                              <td className="px-4 py-3 text-xs text-[#292524]">
                                {(po.items || [])
                                  .map((it) => `${it.materialName} (${it.quantity} ${it.unit})`)
                                  .join(', ')}
                              </td>
                              <td className="px-4 py-3 font-semibold text-[#292524]">
                                {formatCurrency(po.totalCost)}
                              </td>
                              <td className="px-4 py-3 text-xs text-[#78716C]">
                                Due {formatDate(po.expectedDeliveryDate)}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                    PO_BADGE[po.status] || 'bg-[#F0E9DC] text-[#78716C]'
                                  }`}
                                >
                                  {po.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                {canReceive ? (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => openReceiveModal(po)}
                                  >
                                    <PackageCheck className="w-3.5 h-3.5" />
                                    Receive Stock
                                  </Button>
                                ) : (
                                  <span className="text-xs text-[#52796F] font-medium">
                                    Completed
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {poPagination.totalPages > 1 && (
                <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
                  <span>
                    Page {poPagination.page} of {poPagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={poPage <= 1}
                      onClick={() => {
                        setPoLoading(true);
                        setPoPage((p) => p - 1);
                      }}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={poPage >= poPagination.totalPages}
                      onClick={() => {
                        setPoLoading(true);
                        setPoPage((p) => p + 1);
                      }}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm">
              <SearchBar
                value={supSearch}
                onChange={(val) => {
                  setSupLoading(true);
                  setSupSearch(val);
                  setSupPage(1);
                }}
                placeholder="Search suppliers by name or location..."
                className="sm:w-80"
              />
            </div>

            <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
              {supLoading ? (
                <Loader label="Loading craft suppliers..." />
              ) : (
                <>
                  <div className="md:hidden divide-y divide-[#E3D8C8]">
                    {suppliers.map((sup) => (
                      <div key={sup._id} className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-[#292524] truncate">
                              {sup.name}
                            </p>
                            <p className="text-xs text-[#78716C]">{sup.phone}</p>
                            {sup.email && (
                              <p className="text-xs text-[#78716C] truncate">{sup.email}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openSupplierDetails(sup)}
                              className="p-2 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                              aria-label="Supplier Details"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSupplier(sup);
                                setSupFormData({
                                  name: sup.name || '',
                                  phone: sup.phone || '',
                                  email: sup.email || '',
                                  address: sup.address || '',
                                });
                                setSupFormError('');
                                setSupFormOpen(true);
                              }}
                              className="p-2 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                              aria-label="Edit Supplier"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            {/* Added Delete Supplier button */}
                            <button
                              type="button"
                              onClick={() => setDeleteSupplierTarget(sup)}
                              className="p-2 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                              aria-label="Delete Supplier"
                              title="Delete Supplier"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {sup.address && (
                          <p className="text-xs text-[#78716C]">{sup.address}</p>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                        <tr>
                          <th className="px-4 py-3">Supplier Name</th>
                          <th className="px-4 py-3">Phone</th>
                          <th className="px-4 py-3">Email</th>
                          <th className="px-4 py-3">Address</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3D8C8]">
                        {suppliers.map((sup) => (
                          <tr key={sup._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                            <td className="px-4 py-3 font-semibold text-[#292524]">{sup.name}</td>
                            <td className="px-4 py-3 text-[#292524]">{sup.phone}</td>
                            <td className="px-4 py-3 text-[#78716C]">{sup.email || '—'}</td>
                            <td className="px-4 py-3 text-xs text-[#78716C]">
                              {sup.address || '—'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openSupplierDetails(sup)}
                                  className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                                  title="Supplier Details"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSupplier(sup);
                                    setSupFormData({
                                      name: sup.name || '',
                                      phone: sup.phone || '',
                                      email: sup.email || '',
                                      address: sup.address || '',
                                    });
                                    setSupFormError('');
                                    setSupFormOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                                  title="Edit Supplier"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>

                                {/* Added Delete Supplier button */}
                                <button
                                  type="button"
                                  onClick={() => setDeleteSupplierTarget(sup)}
                                  className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                                  title="Delete Supplier"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {supPagination.totalPages > 1 && (
                <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
                  <span>
                    Page {supPagination.page} of {supPagination.totalPages}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={supPage <= 1}
                      onClick={() => {
                        setSupLoading(true);
                        setSupPage((p) => p - 1);
                      }}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={supPage >= supPagination.totalPages}
                      onClick={() => {
                        setSupLoading(true);
                        setSupPage((p) => p + 1);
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

      {/* Create PO Modal */}
      <Modal
        isOpen={poFormOpen}
        onClose={() => setPoFormOpen(false)}
        title="Create Raw Material Purchase Order"
        size="lg"
      >
        <form onSubmit={handleCreatePo} className="space-y-4">
          {poFormError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {poFormError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Supplier</label>
              <select
                required
                value={poFormData.supplier}
                onChange={(e) => setPoFormData({ ...poFormData, supplier: e.target.value })}
                className={inputClass}
              >
                <option value="">Select supplier...</option>
                {allSuppliers.map((sup) => (
                  <option key={sup._id} value={sup._id}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Expected Delivery Date
              </label>
              <input
                type="date"
                required
                value={poFormData.expectedDeliveryDate}
                onChange={(e) =>
                  setPoFormData({ ...poFormData, expectedDeliveryDate: e.target.value })
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="border-t border-[#E3D8C8] pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                Material Items
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setPoFormData((prev) => ({
                    ...prev,
                    items: [...prev.items, { material: '', quantity: 1, unitCost: '' }],
                  }))
                }
              >
                <Plus className="w-3.5 h-3.5" />
                Add Material
              </Button>
            </div>

            {poFormData.items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2.5 sm:p-0 rounded-xl bg-[#F0E9DC]/50 sm:bg-transparent border border-[#E3D8C8] sm:border-0">
                <div className="col-span-12 sm:col-span-6">
                  <select
                    required
                    value={item.material}
                    onChange={(e) => updatePoItem(idx, 'material', e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Select material...</option>
                    {allMaterials.map((m) => (
                      <option key={m._id} value={m._id}>
                        {m.name} ({m.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={item.quantity}
                    onChange={(e) => updatePoItem(idx, 'quantity', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Unit cost"
                    value={item.unitCost}
                    onChange={(e) => updatePoItem(idx, 'unitCost', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 text-right">
                  {poFormData.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPoFormData((prev) => ({
                          ...prev,
                          items: prev.items.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#DC2626]/10 hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <div className="text-right text-sm font-bold text-[#292524]">
              Estimated Cost: {formatCurrency(estimatedPoTotal)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Notes</label>
            <textarea
              rows={2}
              value={poFormData.notes}
              onChange={(e) => setPoFormData({ ...poFormData, notes: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPoFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={poSaving}>
              Create Purchase Order
            </Button>
          </div>
        </form>
      </Modal>

      {/* Receive Stock Modal */}
      <Modal
        isOpen={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title={`Receive Stock: ${receiveTarget?.poNumber || ''}`}
      >
        <form onSubmit={handleReceiveSubmit} className="space-y-4">
          {receiveError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {receiveError}
            </div>
          )}

          <div className="space-y-3">
            {receiveLines.map((line, idx) => (
              <div
                key={line.material}
                className="p-3 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#292524]">{line.materialName}</p>
                  <p className="text-xs text-[#78716C]">
                    Ordered {line.ordered} {line.unit} • Remaining {line.remaining} {line.unit}
                  </p>
                </div>
                <input
                  type="number"
                  min="0"
                  max={line.remaining}
                  step="0.01"
                  value={line.receiveQuantity}
                  onChange={(e) =>
                    setReceiveLines((prev) =>
                      prev.map((l, i) => (i === idx ? { ...l, receiveQuantity: e.target.value } : l))
                    )
                  }
                  className="w-24 px-2.5 py-1.5 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524]"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReceiveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={receiving}>
              Receive into Inventory
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Supplier Modal */}
      <Modal
        isOpen={supFormOpen}
        onClose={() => setSupFormOpen(false)}
        title={editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          {supFormError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {supFormError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Supplier Name
              </label>
              <input
                type="text"
                required
                value={supFormData.name}
                onChange={(e) => setSupFormData({ ...supFormData, name: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Phone</label>
              <input
                type="text"
                required
                value={supFormData.phone}
                onChange={(e) => setSupFormData({ ...supFormData, phone: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Email</label>
              <input
                type="email"
                value={supFormData.email}
                onChange={(e) => setSupFormData({ ...supFormData, email: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Location</label>
              <input
                type="text"
                value={supFormData.address}
                onChange={(e) => setSupFormData({ ...supFormData, address: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSupFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={supSaving}>
              {editingSupplier ? 'Save Changes' : 'Add Supplier'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Supplier Profile Modal */}
      <Modal
        isOpen={supDetailOpen}
        onClose={() => setSupDetailOpen(false)}
        title={`Supplier: ${supDetails?.supplier?.name || ''}`}
      >
        {supDetailLoading ? (
          <Loader label="Loading supplier details..." />
        ) : (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#F0E9DC]/70 border border-[#E3D8C8] text-xs space-y-1">
              <p className="font-semibold text-[#292524]">{supDetails?.supplier?.phone}</p>
              <p className="text-[#78716C]">{supDetails?.supplier?.email || 'No email'}</p>
              <p className="text-[#78716C]">{supDetails?.supplier?.address || 'No address'}</p>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                Purchase Order History
              </h4>
              {supDetails?.purchaseOrders?.length ? (
                <div className="divide-y divide-[#E3D8C8] border border-[#E3D8C8] rounded-xl bg-white">
                  {supDetails.purchaseOrders.map((po) => (
                    <div key={po._id} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-[#292524]">{po.poNumber}</p>
                        <p className="text-[#78716C]">{po.status}</p>
                      </div>
                      <p className="font-bold text-[#8B4513]">{formatCurrency(po.totalCost)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#78716C]">No purchase orders placed yet.</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Added Delete Supplier Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteSupplierTarget)}
        onClose={() => setDeleteSupplierTarget(null)}
        title="Delete Supplier"
        size="sm"
      >
        <p className="text-sm text-[#78716C]">
          Are you sure you want to permanently delete{' '}
          <span className="font-semibold text-[#292524]">
            {deleteSupplierTarget?.name}
          </span>
          ?
        </p>

        <p className="mt-2 text-xs text-[#DC2626]">
          Suppliers linked to purchase orders cannot be deleted.
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => setDeleteSupplierTarget(null)}
          >
            Cancel
          </Button>

          <Button
            variant="danger"
            loading={supplierDeleting}
            onClick={handleDeleteSupplier}
          >
            Delete Permanently
          </Button>
        </div>
      </Modal>
    </MainLayout>
  );
}
