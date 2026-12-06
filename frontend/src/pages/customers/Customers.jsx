import { AlertCircle, Eye, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency, formatDate } from '../../utils/formatters';

const CUSTOMER_TYPES = ['Individual', 'Retail', 'Wholesale', 'Export'];

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  address: '',
  customerType: 'Retail',
};

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [customerMetrics, setCustomerMetrics] = useState({});
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [customerType, setCustomerType] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetails, setSelectedDetails] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      api.get('/customers', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          customerType: customerType || undefined,
        },
      }),
      api.get('/orders', { params: { limit: 100 } }).catch(() => ({ data: { data: {} } })),
    ])
      .then(([res, ordRes]) => {
        if (ignore) return;
        setCustomers(res.data?.data?.customers || []);
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });

        const metrics = {};
        for (const order of ordRes.data?.data?.orders || []) {
          const cid = order.customer?._id || order.customer;
          if (!cid || order.status === 'Cancelled') continue;
          if (!metrics[cid]) {
            metrics[cid] = { totalPurchases: 0, outstandingPayments: 0, orderCount: 0 };
          }
          metrics[cid].totalPurchases += Number(order.totalAmount || 0);
          metrics[cid].orderCount += 1;
          if (order.paymentStatus === 'Unpaid') {
            metrics[cid].outstandingPayments += Number(order.totalAmount || 0);
          } else if (order.paymentStatus === 'Partial') {
            metrics[cid].outstandingPayments += Math.round(Number(order.totalAmount || 0) * 0.5);
          }
        }
        setCustomerMetrics(metrics);
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load customers.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, search, customerType, reloadKey]);

  const fetchCustomers = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  function openCreateModal() {
    setEditingCustomer(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(customer) {
    setEditingCustomer(customer);
    setFormData({
      name: customer.name || '',
      phone: customer.phone || '',
      email: customer.email || '',
      address: customer.address || '',
      customerType: customer.customerType || 'Retail',
    });
    setFormError('');
    setFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editingCustomer) {
        await api.put(`/customers/${editingCustomer._id}`, formData);
        setFeedback({ type: 'success', text: 'Customer updated successfully.' });
      } else {
        await api.post('/customers', formData);
        setFeedback({ type: 'success', text: 'Customer added successfully.' });
      }
      setFormOpen(false);
      fetchCustomers();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  }

  async function openDetailsModal(customer) {
    setDetailOpen(true);
    setDetailLoading(true);
    setSelectedDetails({ customer, orders: [] });
    try {
      const res = await api.get(`/customers/${customer._id}`);
      setSelectedDetails(res.data?.data || { customer, orders: [] });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Unable to load customer order history.',
      });
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback({ type: '', text: '' });
    try {
      await api.delete(`/customers/${deleteTarget._id}`);
      setFeedback({ type: 'success', text: `Deleted customer "${deleteTarget.name}".` });
      setDeleteTarget(null);
      fetchCustomers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Unable to delete customer.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  const profileMetrics = selectedDetails?.customer
    ? customerMetrics[selectedDetails.customer._id] || {
        totalPurchases: (selectedDetails.orders || []).reduce(
          (s, o) => s + Number(o.totalAmount || 0),
          0
        ),
        outstandingPayments: 0,
        orderCount: (selectedDetails.orders || []).length,
      }
    : null;

  return (
    <MainLayout title="Customers">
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

        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search customers by name, phone, or email..."
              className="sm:w-80"
            />
            <select
              value={customerType}
              onChange={(e) => {
                setCustomerType(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
            >
              <option value="">All Customer Types</option>
              {CUSTOMER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <Button onClick={openCreateModal} className="w-full sm:w-auto">
            <Plus className="w-4 h-4" />
            Add Customer
          </Button>
        </div>

        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading customer directory..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#DC2626]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : customers.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="w-10 h-10 text-[#D4A373] mx-auto" />
              <p className="mt-3 text-sm font-semibold text-[#292524]">No customers found</p>
              <p className="mt-1 text-xs text-[#78716C]">
                Add retail, corporate gifting, or export buyers to start tracking orders.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-[#E3D8C8]">
                {customers.map((c) => {
                  const m = customerMetrics[c._id] || {
                    totalPurchases: 0,
                    outstandingPayments: 0,
                    orderCount: 0,
                  };
                  return (
                    <div key={c._id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#292524] truncate">{c.name}</p>
                          <p className="text-xs text-[#78716C] truncate">{c.phone}</p>
                        </div>
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F0E9DC] text-[#8B4513] shrink-0">
                          {c.customerType}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs bg-[#F0E9DC]/60 border border-[#E3D8C8] rounded-xl p-2.5">
                        <div>
                          <p className="text-[#78716C]">Total Purchases</p>
                          <p className="font-bold text-[#292524]">
                            {formatCurrency(m.totalPurchases)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#78716C]">Outstanding</p>
                          <p
                            className={`font-bold ${
                              m.outstandingPayments > 0 ? 'text-[#D97706]' : 'text-[#52796F]'
                            }`}
                          >
                            {formatCurrency(m.outstandingPayments)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-1 pt-1">
                        <Button size="sm" variant="secondary" onClick={() => openDetailsModal(c)}>
                          <Eye className="w-3.5 h-3.5" />
                          Profile
                        </Button>
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="p-2 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                          aria-label="Edit customer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="p-2 rounded-lg text-[#78716C] hover:bg-[#DC2626]/10 hover:text-[#DC2626] cursor-pointer"
                          aria-label="Delete customer"
                        >
                          <Trash2 className="w-4 h-4" />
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
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Total Purchases</th>
                      <th className="px-4 py-3">Outstanding</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3D8C8]">
                    {customers.map((c) => {
                      const m = customerMetrics[c._id] || {
                        totalPurchases: 0,
                        outstandingPayments: 0,
                        orderCount: 0,
                      };
                      return (
                        <tr key={c._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#292524]">{c.name}</p>
                            <p className="text-xs text-[#78716C] truncate max-w-xs">
                              {c.address || 'No address provided'}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F0E9DC] text-[#8B4513]">
                              {c.customerType}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-[#292524]">{c.phone}</p>
                            <p className="text-xs text-[#78716C]">{c.email || '—'}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#292524]">
                              {formatCurrency(m.totalPurchases)}
                            </p>
                            <p className="text-xs text-[#78716C]">{m.orderCount} order(s)</p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                m.outstandingPayments > 0
                                  ? 'bg-[#D97706]/15 text-[#D97706]'
                                  : 'bg-[#52796F]/15 text-[#52796F]'
                              }`}
                            >
                              {formatCurrency(m.outstandingPayments)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openDetailsModal(c)}
                                className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                                title="Customer Profile & Order History"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(c)}
                                className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#F0E9DC] hover:text-[#8B4513] cursor-pointer"
                                title="Edit Customer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#DC2626]/10 hover:text-[#DC2626] cursor-pointer"
                                title="Delete Customer"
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
            </>
          )}

          {pagination.totalPages > 1 && (
            <div className="px-4 py-3 border-t border-[#E3D8C8] flex items-center justify-between text-xs text-[#78716C]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} customers)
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

      {/* Add / Edit Customer Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Vaanam Eco Boutique"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Customer Type
              </label>
              <select
                value={formData.customerType}
                onChange={(e) => setFormData({ ...formData, customerType: e.target.value })}
                className={inputClass}
              >
                {CUSTOMER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+91 98401 22334"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="buyer@example.com"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Address</label>
            <textarea
              rows={2}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="City, State, PIN"
              className={inputClass}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingCustomer ? 'Save Changes' : 'Add Customer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Customer Profile & Order History Modal */}
      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={`Customer Profile: ${selectedDetails?.customer?.name || ''}`}
        size="lg"
      >
        {detailLoading ? (
          <Loader label="Loading customer profile..." />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F0E9DC]/70 border border-[#E3D8C8] p-4 rounded-2xl text-sm">
              <div>
                <span className="text-xs text-[#78716C]">Phone & Email</span>
                <p className="font-semibold text-[#292524]">{selectedDetails?.customer?.phone}</p>
                <p className="text-xs text-[#78716C]">
                  {selectedDetails?.customer?.email || 'No email'}
                </p>
              </div>
              <div>
                <span className="text-xs text-[#78716C]">Total Purchases</span>
                <p className="text-lg font-bold text-[#292524]">
                  {formatCurrency(profileMetrics?.totalPurchases || 0)}
                </p>
                <p className="text-xs text-[#78716C]">{profileMetrics?.orderCount || 0} order(s)</p>
              </div>
              <div>
                <span className="text-xs text-[#78716C]">Outstanding Payments</span>
                <p
                  className={`text-lg font-bold ${
                    (profileMetrics?.outstandingPayments || 0) > 0
                      ? 'text-[#D97706]'
                      : 'text-[#52796F]'
                  }`}
                >
                  {formatCurrency(profileMetrics?.outstandingPayments || 0)}
                </p>
                <p className="text-xs text-[#78716C]">
                  {selectedDetails?.customer?.customerType}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                Order History
              </h4>
              {selectedDetails?.orders?.length ? (
                <div className="divide-y divide-[#E3D8C8] border border-[#E3D8C8] rounded-2xl bg-white">
                  {selectedDetails.orders.map((order) => (
                    <div
                      key={order._id}
                      className="p-3 flex items-center justify-between text-sm"
                    >
                      <div>
                        <p className="font-semibold text-[#292524]">{order.orderNumber}</p>
                        <p className="text-xs text-[#78716C]">
                          {formatDate(order.orderDate)} • {order.status} • {order.paymentStatus}
                        </p>
                      </div>
                      <p className="font-bold text-[#8B4513]">
                        {formatCurrency(order.totalAmount)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#78716C] py-4 text-center border border-dashed border-[#E3D8C8] rounded-2xl">
                  No orders recorded for this customer yet.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Customer"
        size="sm"
      >
        <p className="text-sm text-[#78716C]">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-[#292524]">{deleteTarget?.name}</span>? Customers
          with existing orders cannot be deleted.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={handleDelete}>
            Delete
          </Button>
        </div>
      </Modal>
    </MainLayout>
  );
}
