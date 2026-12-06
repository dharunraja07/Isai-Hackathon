import {
  AlertCircle,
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
  Pending: 'bg-slate-100 text-slate-700',
  Ordered: 'bg-blue-50 text-[#2563EB]',
  'Partially Received': 'bg-amber-50 text-[#F59E0B]',
  Received: 'bg-emerald-50 text-[#22C55E]',
  Cancelled: 'bg-red-50 text-[#EF4444]',
};

const EMPTY_SUPPLIER = {
  name: '',
  phone: '',
  email: '',
  address: '',
};

function createEmptyPoForm() {
  const delivery = new Date();
  delivery.setDate(delivery.getDate() + 7);
  return {
    supplier: '',
    expectedDeliveryDate: toInputDate(delivery),
    notes: '',
    items: [{ material: '', quantity: 1, unitCost: '' }],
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
  const [poFormData, setPoFormData] = useState(createEmptyPoForm);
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

  const estimatedPoTotal = poFormData.items.reduce((sum, item) => {
    const qty = Number(item.quantity) || 0;
    const cost = Number(item.unitCost) || 0;
    return sum + qty * cost;
  }, 0);

  return (
    <MainLayout title="Procurement">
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

        <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('purchaseOrders')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'purchaseOrders'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            Purchase Orders
          </button>
          <button
            type="button"
            onClick={() => {
              setSupLoading(true);
              setActiveTab('suppliers');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'suppliers'
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            Suppliers
          </button>
        </div>

        {activeTab === 'purchaseOrders' ? (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                <SearchBar
                  value={poSearch}
                  onChange={(val) => {
                    setPoSearch(val);
                    setPoPage(1);
                  }}
                  placeholder="Search by PO # or supplier..."
                  className="sm:w-72"
                />
                <select
                  value={poStatusFilter}
                  onChange={(e) => {
                    setPoStatusFilter(e.target.value);
                    setPoPage(1);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                >
                  <option value="">All Statuses</option>
                  {PO_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                className="w-full sm:w-auto"
                onClick={() => {
                  setPoFormData(createEmptyPoForm());
                  setPoFormError('');
                  setPoFormOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                New Purchase Order
              </Button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {poLoading ? (
                <Loader label="Loading purchase orders..." />
              ) : poError ? (
                <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
                  <AlertCircle className="w-4 h-4" />
                  <span>{poError}</span>
                </div>
              ) : purchaseOrders.length === 0 ? (
                <div className="p-12 text-center">
                  <PackageCheck className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="mt-3 text-sm font-medium text-[#111827]">No purchase orders yet</p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Create a purchase order to procure raw materials from suppliers.
                  </p>
                </div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100">
                    {purchaseOrders.map((po) => {
                      const canReceive = !['Received', 'Cancelled'].includes(po.status);
                      return (
                        <div key={po._id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#111827]">{po.poNumber}</p>
                              <p className="text-xs text-[#6B7280] truncate">
                                {po.supplier?.name || '—'}
                              </p>
                            </div>
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                                PO_BADGE[po.status] || 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {po.status}
                            </span>
                          </div>
                          <p className="text-xs text-[#6B7280]">
                            {po.items
                              .map(
                                (i) =>
                                  `${i.materialName} (${i.receivedQuantity}/${i.quantity} ${i.unit})`
                              )
                              .join(', ')}
                          </p>
                          <div className="flex items-center justify-between text-xs bg-slate-50 rounded-lg p-2.5">
                            <span className="font-semibold text-[#111827]">
                              {formatCurrency(po.totalAmount)}
                            </span>
                            <span className="text-[#6B7280]">
                              ETA: {formatDate(po.expectedDeliveryDate)}
                            </span>
                          </div>
                          {canReceive && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="w-full"
                              onClick={() => openReceiveModal(po)}
                            >
                              <PackageCheck className="w-3.5 h-3.5 text-[#22C55E]" />
                              Receive Materials
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                          <th className="px-6 py-3">PO #</th>
                          <th className="px-6 py-3">Supplier</th>
                          <th className="px-6 py-3">Materials</th>
                          <th className="px-6 py-3">Total</th>
                          <th className="px-6 py-3">Expected Delivery</th>
                          <th className="px-6 py-3">Status</th>
                          <th className="px-6 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {purchaseOrders.map((po) => {
                          const canReceive = !['Received', 'Cancelled'].includes(po.status);
                          return (
                            <tr key={po._id} className="hover:bg-slate-50/60">
                              <td className="px-6 py-3.5 font-semibold text-[#111827]">
                                {po.poNumber}
                              </td>
                              <td className="px-6 py-3.5">
                                <p className="font-medium text-[#111827]">
                                  {po.supplier?.name || '—'}
                                </p>
                                <p className="text-xs text-[#6B7280]">{po.supplier?.phone}</p>
                              </td>
                              <td className="px-6 py-3.5 text-xs text-[#6B7280]">
                                {po.items
                                  .map(
                                    (i) =>
                                      `${i.materialName} (${i.receivedQuantity}/${i.quantity} ${i.unit})`
                                  )
                                  .join(', ')}
                              </td>
                              <td className="px-6 py-3.5 font-semibold text-[#111827]">
                                {formatCurrency(po.totalAmount)}
                              </td>
                              <td className="px-6 py-3.5 text-[#6B7280]">
                                {formatDate(po.expectedDeliveryDate)}
                              </td>
                              <td className="px-6 py-3.5">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                    PO_BADGE[po.status] || 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {po.status}
                                </span>
                              </td>
                              <td className="px-6 py-3.5 text-right">
                                {canReceive ? (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => openReceiveModal(po)}
                                  >
                                    <PackageCheck className="w-3.5 h-3.5 text-[#22C55E]" />
                                    Receive
                                  </Button>
                                ) : (
                                  <span className="text-xs text-[#6B7280]">—</span>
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
                <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#6B7280]">
                  <span>
                    Page {poPagination.page} of {poPagination.totalPages} ({poPagination.total}{' '}
                    total)
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={poPage <= 1}
                      onClick={() => setPoPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={poPage >= poPagination.totalPages}
                      onClick={() => setPoPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <SearchBar
                value={supSearch}
                onChange={(val) => {
                  setSupLoading(true);
                  setSupSearch(val);
                  setSupPage(1);
                }}
                placeholder="Search suppliers by name or phone..."
                className="sm:w-80"
              />
              <Button
                className="w-full sm:w-auto"
                onClick={() => {
                  setEditingSupplier(null);
                  setSupFormData(EMPTY_SUPPLIER);
                  setSupFormError('');
                  setSupFormOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                Add Supplier
              </Button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              {supLoading ? (
                <Loader label="Loading suppliers..." />
              ) : suppliers.length === 0 ? (
                <div className="p-12 text-center text-sm text-[#6B7280]">No suppliers found.</div>
              ) : (
                <>
                  <div className="md:hidden divide-y divide-slate-100">
                    {suppliers.map((sup) => (
                      <div key={sup._id} className="p-4 space-y-3">
                        <div>
                          <p className="font-semibold text-[#111827]">{sup.name}</p>
                          <p className="text-xs text-[#6B7280] mt-0.5">
                            {sup.phone}
                            {sup.email ? ` • ${sup.email}` : ''}
                          </p>
                          {sup.address && (
                            <p className="text-xs text-[#6B7280] mt-1">{sup.address}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="flex-1"
                            onClick={() => openSupplierDetails(sup)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            History
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="flex-1"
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
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                          <th className="px-6 py-3">Supplier</th>
                          <th className="px-6 py-3">Phone</th>
                          <th className="px-6 py-3">Email</th>
                          <th className="px-6 py-3">Address</th>
                          <th className="px-6 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {suppliers.map((sup) => (
                          <tr key={sup._id} className="hover:bg-slate-50/60">
                            <td className="px-6 py-3.5 font-medium text-[#111827]">{sup.name}</td>
                            <td className="px-6 py-3.5 text-[#6B7280]">{sup.phone}</td>
                            <td className="px-6 py-3.5 text-[#6B7280]">{sup.email || '—'}</td>
                            <td className="px-6 py-3.5 text-[#6B7280] max-w-xs truncate">
                              {sup.address || '—'}
                            </td>
                            <td className="px-6 py-3.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openSupplierDetails(sup)}
                                  className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                                  title="View purchase history"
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
                                  className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#111827] cursor-pointer"
                                  title="Edit supplier"
                                >
                                  <Pencil className="w-4 h-4" />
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
                <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#6B7280]">
                  <span>
                    Page {supPagination.page} of {supPagination.totalPages} ({supPagination.total}{' '}
                    total)
                  </span>
                  <div className="flex items-center gap-2">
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
          </>
        )}
      </div>

      <Modal
        isOpen={poFormOpen}
        onClose={() => setPoFormOpen(false)}
        title="New Purchase Order"
        size="lg"
      >
        <form onSubmit={handleCreatePo} className="space-y-4">
          {poFormError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {poFormError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Supplier *</label>
              <select
                required
                value={poFormData.supplier}
                onChange={(e) => setPoFormData({ ...poFormData, supplier: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">Select supplier...</option>
                {allSuppliers.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Expected Delivery Date *
              </label>
              <input
                type="date"
                required
                value={poFormData.expectedDeliveryDate}
                onChange={(e) =>
                  setPoFormData({ ...poFormData, expectedDeliveryDate: e.target.value })
                }
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[#111827]">Raw Materials *</label>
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

            <div className="space-y-2">
              {poFormData.items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <select
                      required
                      value={item.material}
                      onChange={(e) => updatePoItem(idx, 'material', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    >
                      <option value="">Select material...</option>
                      {allMaterials.map((m) => (
                        <option key={m._id} value={m._id}>
                          {m.name} ({m.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => updatePoItem(idx, 'quantity', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      placeholder="Unit Cost"
                      value={item.unitCost}
                      onChange={(e) => updatePoItem(idx, 'unitCost', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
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
                        className="p-1.5 rounded-lg text-[#6B7280] hover:bg-red-50 hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="text-right text-sm pt-1">
              <span className="text-[#6B7280] mr-2">Estimated Total:</span>
              <span className="font-bold text-[#111827]">{formatCurrency(estimatedPoTotal)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPoFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={poSaving}>
              Create Purchase Order
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title={`Receive Materials — ${receiveTarget?.poNumber || ''}`}
        subtitle="Receiving materials increases raw material stock and creates IN stock movement records."
      >
        <form onSubmit={handleReceiveSubmit} className="space-y-4">
          {receiveError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {receiveError}
            </div>
          )}

          <div className="space-y-3">
            {receiveLines.map((line, idx) => (
              <div
                key={line.material}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[#111827]">{line.materialName}</p>
                  <p className="text-xs text-[#6B7280]">
                    Ordered: {line.ordered} {line.unit} • Already received: {line.alreadyReceived}{' '}
                    {line.unit} • Remaining: {line.remaining} {line.unit}
                  </p>
                </div>
                <div className="w-full sm:w-36">
                  <input
                    type="number"
                    min="0"
                    max={line.remaining}
                    step="0.01"
                    value={line.receiveQuantity}
                    onChange={(e) =>
                      setReceiveLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, receiveQuantity: e.target.value } : l
                        )
                      )
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReceiveTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={receiving}>
              Confirm Receipt
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={supFormOpen}
        onClose={() => setSupFormOpen(false)}
        title={editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          {supFormError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {supFormError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#111827]">Supplier Name *</label>
            <input
              type="text"
              required
              value={supFormData.name}
              onChange={(e) => setSupFormData({ ...supFormData, name: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="Erode Handloom Mill"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Phone *</label>
              <input
                type="tel"
                required
                value={supFormData.phone}
                onChange={(e) => setSupFormData({ ...supFormData, phone: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">Email</label>
              <input
                type="email"
                value={supFormData.email}
                onChange={(e) => setSupFormData({ ...supFormData, email: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Address</label>
            <textarea
              rows={2}
              value={supFormData.address}
              onChange={(e) => setSupFormData({ ...supFormData, address: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setSupFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={supSaving}>
              {editingSupplier ? 'Save Changes' : 'Add Supplier'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={supDetailOpen}
        onClose={() => setSupDetailOpen(false)}
        title={supDetails?.supplier?.name || 'Supplier History'}
        size="lg"
      >
        {supDetailLoading ? (
          <Loader label="Loading purchase history..." />
        ) : (
          supDetails && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm">
                <div>
                  <p className="text-xs text-[#6B7280]">Phone</p>
                  <p className="font-medium text-[#111827]">{supDetails.supplier.phone}</p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Email</p>
                  <p className="font-medium text-[#111827]">{supDetails.supplier.email || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Address</p>
                  <p className="font-medium text-[#111827]">{supDetails.supplier.address || '—'}</p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                {!supDetails.purchaseOrders?.length ? (
                  <p className="p-6 text-center text-xs text-[#6B7280]">
                    No purchase orders placed with this supplier yet.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-2.5">PO #</th>
                        <th className="px-4 py-2.5">Order Date</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {supDetails.purchaseOrders.map((po) => (
                        <tr key={po._id}>
                          <td className="px-4 py-2.5 font-medium text-[#111827]">{po.poNumber}</td>
                          <td className="px-4 py-2.5 text-[#6B7280]">
                            {formatDate(po.orderDate)}
                          </td>
                          <td className="px-4 py-2.5">{po.status}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#111827]">
                            {formatCurrency(po.totalAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </MainLayout>
  );
}
