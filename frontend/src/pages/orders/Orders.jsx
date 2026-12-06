import {
  AlertCircle,
  FileText,
  Pencil,
  Plus,
  Printer,
  ShoppingBag,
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

const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Material Procurement',
  'In Production',
  'Quality Check',
  'Completed',
  'Delivered',
  'Cancelled',
];

const PAYMENT_STATUSES = ['Unpaid', 'Partial', 'Paid'];

const STATUS_BADGE = {
  Pending: 'bg-slate-100 text-slate-700',
  Confirmed: 'bg-blue-50 text-[#2563EB]',
  'Material Procurement': 'bg-amber-50 text-[#F59E0B]',
  'In Production': 'bg-indigo-50 text-indigo-600',
  'Quality Check': 'bg-purple-50 text-purple-600',
  Completed: 'bg-emerald-50 text-[#22C55E]',
  Delivered: 'bg-emerald-100 text-emerald-800',
  Cancelled: 'bg-red-50 text-[#EF4444]',
};

const PAYMENT_BADGE = {
  Unpaid: 'bg-red-50 text-[#EF4444]',
  Partial: 'bg-amber-50 text-[#F59E0B]',
  Paid: 'bg-emerald-50 text-[#22C55E]',
};

function createEmptyOrderForm() {
  const defaultDelivery = new Date();
  defaultDelivery.setDate(defaultDelivery.getDate() + 14);
  return {
    customer: '',
    orderDate: toInputDate(new Date()),
    expectedDeliveryDate: toInputDate(defaultDelivery),
    paymentStatus: 'Unpaid',
    notes: '',
    items: [{ product: '', quantity: 1 }],
  };
}

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [formData, setFormData] = useState(createEmptyOrderForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const [statusModalOrder, setStatusModalOrder] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [nextPaymentStatus, setNextPaymentStatus] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get('/orders', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          paymentStatus: paymentFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setOrders(res.data?.data?.orders || []);
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load orders.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, search, statusFilter, paymentFilter, reloadKey]);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get('/customers', { params: { limit: 100 } }),
      api.get('/products', { params: { limit: 100 } }),
    ])
      .then(([custRes, prodRes]) => {
        if (ignore) return;
        setCustomers(custRes.data?.data?.customers || []);
        setProducts(prodRes.data?.data?.products || []);
      })
      .catch(() => {
        // Reference errors surface when opening the order modal if empty
      });

    return () => {
      ignore = true;
    };
  }, []);

  const fetchOrders = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  const productMap = new Map(products.map((p) => [p._id, p]));

  function openCreateModal() {
    setEditingOrder(null);
    setFormData(createEmptyOrderForm());
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(order) {
    setEditingOrder(order);
    setFormData({
      customer: order.customer?._id || order.customer || '',
      orderDate: toInputDate(order.orderDate),
      expectedDeliveryDate: toInputDate(order.expectedDeliveryDate),
      paymentStatus: order.paymentStatus || 'Unpaid',
      notes: order.notes || '',
      items: (order.items || []).map((item) => ({
        product: item.product?._id || item.product,
        quantity: item.quantity,
      })),
    });
    setFormError('');
    setFormOpen(true);
  }

  function updateItemRow(index, field, value) {
    setFormData((prev) => {
      const updated = prev.items.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      );
      return { ...prev, items: updated };
    });
  }

  function addItemRow() {
    setFormData((prev) => ({
      ...prev,
      items: [...prev.items, { product: '', quantity: 1 }],
    }));
  }

  function removeItemRow(index) {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  }

  const estimatedTotal = formData.items.reduce((sum, item) => {
    const prod = productMap.get(item.product);
    const qty = Number(item.quantity) || 0;
    return sum + (prod ? prod.sellingPrice * qty : 0);
  }, 0);

  async function handleSaveOrder(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        customer: formData.customer,
        orderDate: formData.orderDate,
        expectedDeliveryDate: formData.expectedDeliveryDate,
        paymentStatus: formData.paymentStatus,
        notes: formData.notes,
        items: formData.items.map((item) => ({
          product: item.product,
          quantity: Number(item.quantity),
        })),
      };

      if (editingOrder) {
        await api.put(`/orders/${editingOrder._id}`, payload);
        setFeedback({ type: 'success', text: 'Order updated and totals recalculated.' });
      } else {
        await api.post('/orders', payload);
        setFeedback({ type: 'success', text: 'Order created successfully.' });
      }
      setFormOpen(false);
      fetchOrders();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save order.');
    } finally {
      setSaving(false);
    }
  }

  function openStatusModal(order) {
    setStatusModalOrder(order);
    setNextStatus(order.status);
    setNextPaymentStatus(order.paymentStatus);
  }

  async function handleStatusUpdate(e) {
    e.preventDefault();
    if (!statusModalOrder) return;
    setUpdatingStatus(true);
    try {
      await api.patch(`/orders/${statusModalOrder._id}/status`, {
        status: nextStatus,
        paymentStatus: nextPaymentStatus,
      });
      setFeedback({
        type: 'success',
        text: `Updated ${statusModalOrder.orderNumber} status.`,
      });
      setStatusModalOrder(null);
      fetchOrders();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to update status.',
      });
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <MainLayout title="Orders">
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

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search by order # or customer..."
              className="sm:w-72"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="">All Order Statuses</option>
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <select
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="">All Payments</option>
              {PAYMENT_STATUSES.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
          </div>

          <Button onClick={openCreateModal} className="w-full lg:w-auto">
            <Plus className="w-4 h-4" />
            New Order
          </Button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading orders..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="p-12 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#111827]">No orders found</p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Create a new customer order with one or more products.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {orders.map((order) => (
                  <div key={order._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111827]">{order.orderNumber}</p>
                        <p className="text-xs text-[#6B7280] truncate">
                          {order.customer?.name || 'Unknown'} • {order.items?.length || 0} item(s)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openStatusModal(order)}
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                          STATUS_BADGE[order.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {order.status}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <p className="text-[#6B7280]">Total</p>
                        <p className="font-semibold text-[#111827]">
                          {formatCurrency(order.totalAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#6B7280]">Delivery</p>
                        <p className="font-medium text-[#111827]">
                          {formatDate(order.expectedDeliveryDate)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#6B7280]">Payment</p>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            PAYMENT_BADGE[order.paymentStatus] || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => setInvoiceOrder(order)}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Invoice
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => openStatusModal(order)}
                      >
                        Status
                      </Button>
                      <button
                        type="button"
                        onClick={() => openEditModal(order)}
                        className="p-2 rounded-lg border border-slate-200 text-[#6B7280] hover:bg-slate-50 cursor-pointer"
                        aria-label="Edit order"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-6 py-3">Order #</th>
                      <th className="px-6 py-3">Customer</th>
                      <th className="px-6 py-3">Items</th>
                      <th className="px-6 py-3">Total</th>
                      <th className="px-6 py-3">Delivery</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Payment</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {orders.map((order) => (
                      <tr key={order._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5 font-semibold text-[#111827]">
                          {order.orderNumber}
                        </td>
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-[#111827]">
                            {order.customer?.name || 'Unknown'}
                          </p>
                          <p className="text-xs text-[#6B7280]">{order.customer?.phone}</p>
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280]">
                          {order.items?.length || 0} item(s)
                        </td>
                        <td className="px-6 py-3.5 font-semibold text-[#111827]">
                          {formatCurrency(order.totalAmount)}
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280]">
                          {formatDate(order.expectedDeliveryDate)}
                        </td>
                        <td className="px-6 py-3.5">
                          <button
                            type="button"
                            onClick={() => openStatusModal(order)}
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer ${
                              STATUS_BADGE[order.status] || 'bg-slate-100 text-slate-700'
                            }`}
                            title="Click to update status"
                          >
                            {order.status}
                          </button>
                        </td>
                        <td className="px-6 py-3.5">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              PAYMENT_BADGE[order.paymentStatus] || 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {order.paymentStatus}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(order)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                              title="View Invoice"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(order)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#111827] cursor-pointer"
                              title="Edit order"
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

          {pagination.totalPages > 1 && (
            <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-[#6B7280]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingOrder ? `Edit Order ${editingOrder.orderNumber}` : 'Create New Order'}
        subtitle="Subtotals and total amounts are verified and recalculated on the server."
        size="lg"
      >
        <form onSubmit={handleSaveOrder} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Customer *</label>
              <select
                required
                value={formData.customer}
                onChange={(e) => setFormData({ ...formData, customer: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                <option value="">Select customer...</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.customerType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">Payment Status</label>
              <select
                value={formData.paymentStatus}
                onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {PAYMENT_STATUSES.map((ps) => (
                  <option key={ps} value={ps}>
                    {ps}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Order Date *</label>
              <input
                type="date"
                required
                value={formData.orderDate}
                onChange={(e) => setFormData({ ...formData, orderDate: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Expected Delivery Date *
              </label>
              <input
                type="date"
                required
                value={formData.expectedDeliveryDate}
                onChange={(e) => setFormData({ ...formData, expectedDeliveryDate: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-[#111827]">Order Items *</label>
              <Button type="button" variant="secondary" size="sm" onClick={addItemRow}>
                <Plus className="w-3.5 h-3.5" />
                Add Product
              </Button>
            </div>

            <div className="space-y-2">
              {formData.items.map((item, idx) => {
                const selectedProd = productMap.get(item.product);
                const lineSubtotal = selectedProd
                  ? selectedProd.sellingPrice * (Number(item.quantity) || 0)
                  : 0;
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <div className="col-span-12 sm:col-span-6">
                      <select
                        required
                        value={item.product}
                        onChange={(e) => updateItemRow(idx, 'product', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      >
                        <option value="">Select product...</option>
                        {products
                          .filter((p) => p.isActive || p._id === item.product)
                          .map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.name} — {formatCurrency(p.sellingPrice)} / {p.unit}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="col-span-5 sm:col-span-2">
                      <input
                        type="number"
                        min="1"
                        required
                        value={item.quantity}
                        onChange={(e) => updateItemRow(idx, 'quantity', e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>

                    <div className="col-span-5 sm:col-span-3 text-right text-sm font-semibold text-[#111827]">
                      {formatCurrency(lineSubtotal)}
                    </div>

                    <div className="col-span-2 sm:col-span-1 text-right">
                      {formData.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          className="p-1.5 rounded-lg text-[#6B7280] hover:bg-red-50 hover:text-[#EF4444] cursor-pointer"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 text-sm">
              <span className="text-[#6B7280] mr-2">Estimated Total:</span>
              <span className="font-bold text-[#111827]">{formatCurrency(estimatedTotal)}</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Notes</label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="Packaging or delivery instructions..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingOrder ? 'Update Order' : 'Create Order'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(statusModalOrder)}
        onClose={() => setStatusModalOrder(null)}
        title={`Update Status — ${statusModalOrder?.orderNumber || ''}`}
        size="sm"
      >
        <form onSubmit={handleStatusUpdate} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#111827]">Order Status</label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Payment Status</label>
            <select
              value={nextPaymentStatus}
              onChange={(e) => setNextPaymentStatus(e.target.value)}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              {PAYMENT_STATUSES.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setStatusModalOrder(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={updatingStatus}>
              Update
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(invoiceOrder)}
        onClose={() => setInvoiceOrder(null)}
        title={`Invoice — ${invoiceOrder?.orderNumber || ''}`}
        size="lg"
      >
        {invoiceOrder && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-[#111827]">ArtisanERP Cluster</h3>
                <p className="text-xs text-[#6B7280]">Village Artisan Production & Export Unit</p>
              </div>
              <div className="text-sm sm:text-right">
                <p className="font-semibold text-[#111827]">{invoiceOrder.orderNumber}</p>
                <p className="text-xs text-[#6B7280]">
                  Order Date: {formatDate(invoiceOrder.orderDate)}
                </p>
                <p className="text-xs text-[#6B7280]">
                  Expected Delivery: {formatDate(invoiceOrder.expectedDeliveryDate)}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Bill To
              </p>
              <p className="mt-1 font-semibold text-[#111827]">{invoiceOrder.customer?.name}</p>
              <p className="text-xs text-[#6B7280]">
                {invoiceOrder.customer?.phone}
                {invoiceOrder.customer?.email ? ` • ${invoiceOrder.customer.email}` : ''}
              </p>
              {invoiceOrder.customer?.address && (
                <p className="text-xs text-[#6B7280] mt-0.5">{invoiceOrder.customer.address}</p>
              )}
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-[#6B7280]">
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Unit Price</th>
                    <th className="px-4 py-2.5 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoiceOrder.items?.map((item, index) => (
                    <tr key={index}>
                      <td className="px-4 py-2.5 font-medium text-[#111827]">
                        {item.productName}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#6B7280]">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#6B7280]">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#111827]">
                        {formatCurrency(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#6B7280]">Status:</span>
                <span className="font-semibold text-[#111827]">{invoiceOrder.status}</span>
                <span className="text-slate-300">•</span>
                <span className="text-[#6B7280]">Payment:</span>
                <span className="font-semibold text-[#111827]">{invoiceOrder.paymentStatus}</span>
              </div>
              <div className="text-right">
                <span className="text-sm text-[#6B7280] mr-2">Total Amount:</span>
                <span className="text-xl font-bold text-[#111827]">
                  {formatCurrency(invoiceOrder.totalAmount)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <Button variant="secondary" onClick={() => setInvoiceOrder(null)}>
                Close
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                Print Invoice
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </MainLayout>
  );
}
