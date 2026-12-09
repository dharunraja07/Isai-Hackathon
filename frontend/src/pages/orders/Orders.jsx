import {
  AlertCircle,
  Eye,
  FileText,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Printer,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import FeedbackBanner from '../../components/common/FeedbackBanner';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency, formatDate, toInputDate } from '../../utils/formatters';
import { getProductImage, handleImageError } from '../../utils/productImages';

const ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Material Procurement',
  'In Production',
  'Quality Check',
  'Ready for Dispatch',
  'Shipped',
  'Completed',
  'Delivered',
  'Cancelled',
];

const ORDER_PRIORITIES = ['Normal', 'High', 'Urgent'];
const PAYMENT_STATUSES = ['Unpaid', 'Partial', 'Paid'];

const STATUS_BADGE = {
  Pending: 'bg-[#F0E9DC] text-[#78716C]',
  Confirmed: 'bg-[#8B4513]/15 text-[#8B4513]',
  Processing: 'bg-[#D4A373]/25 text-[#8B4513]',
  'Material Procurement': 'bg-[#D97706]/15 text-[#D97706]',
  'In Production': 'bg-[#8B4513]/15 text-[#8B4513]',
  'Quality Check': 'bg-[#52796F]/15 text-[#52796F]',
  'Ready for Dispatch': 'bg-[#52796F]/20 text-[#52796F]',
  Shipped: 'bg-[#52796F]/20 text-[#52796F]',
  Completed: 'bg-[#52796F]/20 text-[#52796F]',
  Delivered: 'bg-[#52796F] text-white',
  Cancelled: 'bg-[#DC2626]/15 text-[#DC2626]',
};

const PRIORITY_BADGE = {
  Normal: 'bg-[#F0E9DC] text-[#78716C]',
  High: 'bg-[#D97706]/15 text-[#D97706]',
  Urgent: 'bg-[#DC2626]/15 text-[#DC2626]',
};

const PAYMENT_BADGE = {
  Unpaid: 'bg-[#DC2626]/15 text-[#DC2626]',
  Partial: 'bg-[#D97706]/15 text-[#D97706]',
  Paid: 'bg-[#52796F]/15 text-[#52796F]',
};

function createEmptyOrderForm() {
  const defaultDelivery = new Date();
  defaultDelivery.setDate(defaultDelivery.getDate() + 14);
  return {
    customer: '',
    orderDate: toInputDate(new Date()),
    expectedDeliveryDate: toInputDate(defaultDelivery),
    priority: 'Normal',
    paymentStatus: 'Unpaid',
    notes: '',
    items: [{ product: '', quantity: 1 }],
  };
}

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [productions, setProductions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [viewMode, setViewMode] = useState('table');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);
  const [formData, setFormData] = useState(createEmptyOrderForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailOrder, setDetailOrder] = useState(null);
  const [invoiceOrder, setInvoiceOrder] = useState(null);
  const [statusModalOrder, setStatusModalOrder] = useState(null);
  const [nextStatus, setNextStatus] = useState('');
  const [nextPaymentStatus, setNextPaymentStatus] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get('/orders', {
        params: {
          page,
          limit: 12,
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
      api.get('/productions', { params: { limit: 100 } }).catch(() => ({ data: { data: {} } })),
    ])
      .then(([custRes, prodRes, planRes]) => {
        if (ignore) return;
        setCustomers(custRes.data?.data?.customers || []);
        setProducts(prodRes.data?.data?.products || []);
        setProductions(planRes.data?.data?.productions || []);
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  const fetchOrders = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  const productMap = new Map(products.map((p) => [p._id, p]));

  function resolveItemProduct(item) {
    if (item?.product && typeof item.product === 'object') return item.product;
    return productMap.get(item?.product) || null;
  }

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
      priority: order.priority || 'Normal',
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
    setFormData((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) => (idx === index ? { ...item, [field]: value } : item)),
    }));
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
        priority: formData.priority,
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

  async function handleDeleteOrder() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/orders/${deleteTarget._id}`);
      setFeedback({
        type: 'success',
        text: res.data?.message || `Order ${deleteTarget.orderNumber} deleted successfully.`,
      });
      setDeleteTarget(null);
      fetchOrders();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to delete order.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  const detailLinkedPlans = detailOrder
    ? productions.filter((p) => (p.order?._id || p.order) === detailOrder._id)
    : [];

  return (
    <MainLayout title="Orders">
      <div className="space-y-5">
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback({ type: '', text: '' })} />

        {/* Filters + View Toggle + New Order */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search by order # or customer..."
              className="sm:w-64"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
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
              className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
            >
              <option value="">All Payments</option>
              {PAYMENT_STATUSES.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden md:inline-flex rounded-xl border border-[#E3D8C8] bg-[#F0E9DC] p-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                  viewMode === 'table'
                    ? 'bg-[#FFFCF5] text-[#8B4513] shadow-sm'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                  viewMode === 'cards'
                    ? 'bg-[#FFFCF5] text-[#8B4513] shadow-sm'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Cards
              </button>
            </div>

            <Button onClick={openCreateModal} className="w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              New Order
            </Button>
          </div>
        </div>

        {/* Orders Content */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading Kottravai orders..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : orders.length === 0 ? (
            <div className="p-12 text-center">
              <ShoppingBag className="w-10 h-10 text-[#D4A373] mx-auto" />
              <p className="mt-3 text-sm font-semibold text-[#292524]">No orders found</p>
              <p className="mt-1 text-xs text-[#78716C]">
                Create a new customer order using verified Kottravai products.
              </p>
            </div>
          ) : (
            <>
              {/* Card View (always on mobile, or when Cards selected on desktop) */}
              <div
                className={`${
                  viewMode === 'cards'
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4'
                    : 'md:hidden divide-y divide-[#E3D8C8]'
                }`}
              >
                {orders.map((order) => {
                  const firstItem = order.items?.[0];
                  const firstProduct = resolveItemProduct(firstItem);
                  return (
                    <div
                      key={order._id}
                      className={`${
                        viewMode === 'cards'
                          ? 'bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm'
                          : 'p-4'
                      } space-y-3 flex flex-col justify-between`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={getProductImage(firstProduct)}
                              alt={firstItem?.productName || 'Order item'}
                              onError={handleImageError()}
                              className="w-12 h-12 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-[#292524]">{order.orderNumber}</p>
                              <p className="text-xs text-[#78716C] truncate">
                                {order.customer?.name || 'Unknown Customer'}
                              </p>
                              <p className="text-[11px] text-[#8B4513] truncate">
                                {firstItem?.productName}
                                {order.items?.length > 1 ? ` +${order.items.length - 1} more` : ''}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                              PRIORITY_BADGE[order.priority || 'Normal']
                            }`}
                          >
                            {order.priority || 'Normal'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#F0E9DC]/70 border border-[#E3D8C8] p-2.5 text-xs">
                          <div>
                            <p className="text-[#78716C]">Total</p>
                            <p className="font-bold text-[#292524]">
                              {formatCurrency(order.totalAmount)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#78716C]">Delivery</p>
                            <p className="font-medium text-[#292524]">
                              {formatDate(order.expectedDeliveryDate)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#78716C]">Payment</p>
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                PAYMENT_BADGE[order.paymentStatus] || 'bg-[#F0E9DC] text-[#78716C]'
                              }`}
                            >
                              {order.paymentStatus}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => openStatusModal(order)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                            STATUS_BADGE[order.status] || 'bg-[#F0E9DC] text-[#78716C]'
                          }`}
                        >
                          {order.status}
                        </button>
                        <div className="ml-auto flex items-center gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => setDetailOrder(order)}>
                            <Eye className="w-3.5 h-3.5" />
                            Track
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => setInvoiceOrder(order)}>
                            <FileText className="w-3.5 h-3.5" />
                          </Button>
                          <button
                            type="button"
                            onClick={() => openEditModal(order)}
                            className="p-1.5 rounded-lg border border-[#E3D8C8] text-[#78716C] hover:text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                            aria-label="Edit order"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(order)}
                            className="p-1.5 rounded-lg border border-[#E3D8C8] text-[#78716C] hover:text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                            aria-label="Delete order"
                            title="Delete Order"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              {viewMode === 'table' && (
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                      <tr>
                        <th className="px-4 py-3">Order & Products</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Priority</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Delivery</th>
                        <th className="px-4 py-3">Order Status</th>
                        <th className="px-4 py-3">Payment</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3D8C8]">
                      {orders.map((order) => {
                        const firstItem = order.items?.[0];
                        const firstProduct = resolveItemProduct(firstItem);
                        return (
                          <tr key={order._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src={getProductImage(firstProduct)}
                                  alt={firstItem?.productName || 'Kottravai item'}
                                  onError={handleImageError()}
                                  className="w-10 h-10 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                                />
                                <div>
                                  <p className="font-semibold text-[#292524]">{order.orderNumber}</p>
                                  <p className="text-xs text-[#78716C] max-w-[200px] truncate">
                                    {firstItem?.productName}
                                    {order.items?.length > 1
                                      ? ` +${order.items.length - 1} more`
                                      : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#292524]">
                                {order.customer?.name || 'Unknown'}
                              </p>
                              <p className="text-xs text-[#78716C]">
                                {order.customer?.customerType || 'Direct'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  PRIORITY_BADGE[order.priority || 'Normal']
                                }`}
                              >
                                {order.priority || 'Normal'}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-[#292524]">
                              {formatCurrency(order.totalAmount)}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#78716C]">
                              {formatDate(order.expectedDeliveryDate)}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => openStatusModal(order)}
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer ${
                                  STATUS_BADGE[order.status] || 'bg-[#F0E9DC] text-[#78716C]'
                                }`}
                                title="Click to update order status"
                              >
                                {order.status}
                              </button>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  PAYMENT_BADGE[order.paymentStatus] || 'bg-[#F0E9DC] text-[#78716C]'
                                }`}
                              >
                                {order.paymentStatus}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setDetailOrder(order)}
                                  className="p-1.5 rounded-lg text-[#78716C] hover:text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                                  title="Order Details & Tracking"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setInvoiceOrder(order)}
                                  className="p-1.5 rounded-lg text-[#78716C] hover:text-[#52796F] hover:bg-[#F0E9DC] cursor-pointer"
                                  title="View Invoice"
                                >
                                  <FileText className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(order)}
                                  className="p-1.5 rounded-lg text-[#78716C] hover:text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                                  title="Edit Order"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(order)}
                                  className="p-1.5 rounded-lg text-[#78716C] hover:text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                                  title="Delete Order"
                                  aria-label="Delete Order"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} orders)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p - 1);
                  }}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPage((p) => p + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Order Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingOrder ? `Edit Order ${editingOrder.orderNumber}` : 'Create Kottravai Order'}
        size="lg"
      >
        <form onSubmit={handleSaveOrder} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Customer</label>
              <select
                required
                value={formData.customer}
                onChange={(e) => setFormData({ ...formData, customer: e.target.value })}
                className={inputClass}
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
              <label className="block text-xs font-medium text-[#78716C] mb-1">Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className={inputClass}
              >
                {ORDER_PRIORITIES.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Order Date</label>
              <input
                type="date"
                required
                value={formData.orderDate}
                onChange={(e) => setFormData({ ...formData, orderDate: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Expected Delivery
              </label>
              <input
                type="date"
                required
                value={formData.expectedDeliveryDate}
                onChange={(e) =>
                  setFormData({ ...formData, expectedDeliveryDate: e.target.value })
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Payment Status
              </label>
              <select
                value={formData.paymentStatus}
                onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value })}
                className={inputClass}
              >
                {PAYMENT_STATUSES.map((ps) => (
                  <option key={ps} value={ps}>
                    {ps}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Line Items with Live Product Thumbnails */}
          <div className="border-t border-[#E3D8C8] pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                Order Line Items
              </p>
              <Button type="button" variant="secondary" size="sm" onClick={addItemRow}>
                <Plus className="w-3.5 h-3.5" />
                Add Product
              </Button>
            </div>

            {formData.items.map((row, idx) => {
              const selectedProd = productMap.get(row.product);
              const subtotal = selectedProd
                ? selectedProd.sellingPrice * (Number(row.quantity) || 0)
                : 0;
              return (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center bg-[#F0E9DC]/60 border border-[#E3D8C8] p-2.5 rounded-xl"
                >
                  <div className="col-span-2 sm:col-span-1">
                    <img
                      src={getProductImage(selectedProd)}
                      alt={selectedProd?.name || 'Product preview'}
                      onError={handleImageError()}
                      className="w-10 h-10 rounded-lg object-cover border border-[#E3D8C8]"
                    />
                  </div>
                  <div className="col-span-10 sm:col-span-6">
                    <select
                      required
                      value={row.product}
                      onChange={(e) => updateItemRow(idx, 'product', e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select Kottravai product...</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name} ({formatCurrency(p.sellingPrice)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      min="1"
                      required
                      value={row.quantity}
                      onChange={(e) => updateItemRow(idx, 'quantity', e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-2 text-right text-xs font-semibold text-[#292524]">
                    {formatCurrency(subtotal)}
                  </div>
                  <div className="col-span-2 sm:col-span-1 text-right">
                    {formData.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(idx)}
                        className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#DC2626]/10 hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="flex justify-end pt-2 text-sm font-bold text-[#292524]">
              Estimated Order Total: {formatCurrency(estimatedTotal)}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Order Notes</label>
            <textarea
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Packaging, branding sleeve, or delivery notes..."
              className={inputClass}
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

      {/* Order Details & Production Tracking Modal */}
      <Modal
        isOpen={Boolean(detailOrder)}
        onClose={() => setDetailOrder(null)}
        title={detailOrder ? `Order ${detailOrder.orderNumber}` : 'Order Details'}
        size="lg"
      >
        {detailOrder && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F0E9DC]/70 border border-[#E3D8C8] rounded-2xl p-3.5 text-xs">
              <div>
                <p className="text-[#78716C]">Customer</p>
                <p className="mt-0.5 font-semibold text-[#292524]">{detailOrder.customer?.name}</p>
              </div>
              <div>
                <p className="text-[#78716C]">Delivery Due</p>
                <p className="mt-0.5 font-semibold text-[#292524]">
                  {formatDate(detailOrder.expectedDeliveryDate)}
                </p>
              </div>
              <div>
                <p className="text-[#78716C]">Status</p>
                <p className="mt-0.5 font-semibold text-[#8B4513]">{detailOrder.status}</p>
              </div>
              <div>
                <p className="text-[#78716C]">Total Value</p>
                <p className="mt-0.5 font-bold text-[#292524]">
                  {formatCurrency(detailOrder.totalAmount)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                Ordered Kottravai Products
              </h4>
              <div className="divide-y divide-[#E3D8C8] border border-[#E3D8C8] rounded-2xl overflow-hidden bg-white">
                {(detailOrder.items || []).map((item, idx) => {
                  const prod = resolveItemProduct(item);
                  return (
                    <div key={idx} className="p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={getProductImage(prod)}
                          alt={item.productName}
                          onError={handleImageError()}
                          className="w-11 h-11 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#292524] truncate">
                            {item.productName}
                          </p>
                          <p className="text-xs text-[#78716C]">
                            {item.quantity} {item.unit} × {formatCurrency(item.unitPrice)}
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-bold text-[#292524] shrink-0">
                        {formatCurrency(item.subtotal)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                Linked Craft Production Tracking
              </h4>
              {detailLinkedPlans.length === 0 ? (
                <p className="text-xs text-[#78716C] bg-[#F0E9DC]/50 border border-[#E3D8C8] rounded-xl p-3">
                  No production batch linked to this order yet. Create one in Production Management.
                </p>
              ) : (
                <div className="space-y-2">
                  {detailLinkedPlans.map((plan) => {
                    const pct = Math.min(
                      100,
                      Math.round(((plan.completedQuantity || 0) / (plan.plannedQuantity || 1)) * 100)
                    );
                    return (
                      <div
                        key={plan._id}
                        className="p-3 rounded-xl bg-[#F0E9DC]/60 border border-[#E3D8C8] space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#292524]">
                            {plan.planNumber} · {plan.product?.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#FFFCF5] border border-[#E3D8C8] text-[#8B4513] font-medium">
                            {plan.status}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#E3D8C8] overflow-hidden">
                          <div
                            className="h-full bg-[#52796F] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#78716C]">
                          {plan.completedQuantity}/{plan.plannedQuantity} completed ({pct}%) · Target{' '}
                          {formatDate(plan.targetDate)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDetailOrder(null)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  const target = detailOrder;
                  setDetailOrder(null);
                  setInvoiceOrder(target);
                }}
              >
                <FileText className="w-3.5 h-3.5" />
                Open Invoice
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Update Order & Payment Status Modal */}
      <Modal
        isOpen={Boolean(statusModalOrder)}
        onClose={() => setStatusModalOrder(null)}
        title={`Update ${statusModalOrder?.orderNumber || 'Order'} Status`}
        size="sm"
      >
        <form onSubmit={handleStatusUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Order Stage</label>
            <select
              value={nextStatus}
              onChange={(e) => setNextStatus(e.target.value)}
              className={inputClass}
            >
              {ORDER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">
              Payment Status
            </label>
            <select
              value={nextPaymentStatus}
              onChange={(e) => setNextPaymentStatus(e.target.value)}
              className={inputClass}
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
              Save Status
            </Button>
          </div>
        </form>
      </Modal>

      {/* Invoice Preview & Print Modal */}
      <Modal
        isOpen={Boolean(invoiceOrder)}
        onClose={() => setInvoiceOrder(null)}
        title={`Kottravai Invoice ${invoiceOrder?.orderNumber || ''}`}
        size="lg"
      >
        {invoiceOrder && (
          <div className="space-y-5">
            <div className="border-b border-[#E3D8C8] pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#8B4513]">Kottravai — ArtisanERP</h3>
                <p className="text-xs text-[#78716C]">
                  Revival of Heritage · Handcrafted Cluster Invoice (Demo Record)
                </p>
              </div>
              <div className="text-sm sm:text-right">
                <p className="font-bold text-[#292524]">{invoiceOrder.orderNumber}</p>
                <p className="text-xs text-[#78716C]">Date: {formatDate(invoiceOrder.orderDate)}</p>
                <p className="text-xs text-[#78716C]">
                  Delivery Due: {formatDate(invoiceOrder.expectedDeliveryDate)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="bg-[#F0E9DC]/60 border border-[#E3D8C8] rounded-xl p-3">
                <p className="text-xs font-semibold uppercase text-[#78716C]">Billed To</p>
                <p className="font-semibold text-[#292524] mt-1">{invoiceOrder.customer?.name}</p>
                <p className="text-xs text-[#78716C]">{invoiceOrder.customer?.phone}</p>
                <p className="text-xs text-[#78716C]">{invoiceOrder.customer?.email}</p>
              </div>
              <div className="bg-[#F0E9DC]/60 border border-[#E3D8C8] rounded-xl p-3">
                <p className="text-xs font-semibold uppercase text-[#78716C]">Order Status</p>
                <p className="text-sm font-semibold text-[#292524] mt-1">
                  Stage: {invoiceOrder.status}
                </p>
                <p className="text-xs text-[#78716C]">Payment: {invoiceOrder.paymentStatus}</p>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E3D8C8] rounded-2xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F0E9DC] text-xs uppercase text-[#78716C] border-b border-[#E3D8C8]">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Unit Price</th>
                    <th className="px-3 py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3D8C8]">
                  {(invoiceOrder.items || []).map((item, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-medium text-[#292524]">{item.productName}</td>
                      <td className="px-3 py-2 text-right text-[#78716C]">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-3 py-2 text-right text-[#78716C]">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-[#292524]">
                        {formatCurrency(item.subtotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#E3D8C8]">
              <p className="text-xs text-[#78716C]">{invoiceOrder.notes || 'Thank you for supporting rural women artisans.'}</p>
              <p className="text-lg font-bold text-[#8B4513]">
                Total: {formatCurrency(invoiceOrder.totalAmount)}
              </p>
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

      {/* Delete Order Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Order"
        size="sm"
      >
        <p className="text-sm text-[#78716C]">
          Are you sure you want to permanently delete order{' '}
          <span className="font-semibold text-[#292524]">{deleteTarget?.orderNumber}</span>?
        </p>
        <p className="mt-2 text-xs text-[#DC2626]">
          Orders linked to production plans cannot be deleted.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={handleDeleteOrder}>
            Delete Permanently
          </Button>
        </div>
      </Modal>
    </MainLayout>
  );
}
