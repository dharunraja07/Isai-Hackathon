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
    api
      .get('/customers', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          customerType: customerType || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setCustomers(res.data?.data?.customers || []);
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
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

  return (
    <MainLayout title="Customers">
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

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="">All Types</option>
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

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading customers..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : customers.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#111827]">No customers found</p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Add your first buyer, retailer, or export partner to start taking orders.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {customers.map((customer) => (
                  <div key={customer._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#111827] truncate">{customer.name}</p>
                        <p className="text-xs text-[#6B7280] mt-0.5">{customer.phone}</p>
                      </div>
                      <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-[#2563EB] shrink-0">
                        {customer.customerType}
                      </span>
                    </div>
                    {(customer.email || customer.address) && (
                      <div className="text-xs text-[#6B7280] space-y-0.5">
                        {customer.email && <p className="truncate">{customer.email}</p>}
                        {customer.address && <p className="line-clamp-2">{customer.address}</p>}
                      </div>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => openDetailsModal(customer)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Orders
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => openEditModal(customer)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(customer)}
                        className="p-2 rounded-lg border border-slate-200 text-[#EF4444] hover:bg-red-50 cursor-pointer"
                        aria-label="Delete customer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="px-6 py-3">Customer</th>
                      <th className="px-6 py-3">Phone</th>
                      <th className="px-6 py-3">Email</th>
                      <th className="px-6 py-3">Type</th>
                      <th className="px-6 py-3">Address</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {customers.map((customer) => (
                      <tr key={customer._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5 font-medium text-[#111827]">{customer.name}</td>
                        <td className="px-6 py-3.5 text-[#6B7280]">{customer.phone}</td>
                        <td className="px-6 py-3.5 text-[#6B7280]">{customer.email || '—'}</td>
                        <td className="px-6 py-3.5">
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-[#2563EB]">
                            {customer.customerType}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280] max-w-xs truncate">
                          {customer.address || '—'}
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openDetailsModal(customer)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#2563EB] cursor-pointer"
                              title="View details & orders"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(customer)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#111827] cursor-pointer"
                              title="Edit customer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(customer)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-red-50 hover:text-[#EF4444] cursor-pointer"
                              title="Delete customer"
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
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[#111827]">Customer Name *</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="GreenLeaf Exports"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Phone *</label>
              <input
                type="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="9876501234"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-[#111827]">Customer Type</label>
              <select
                value={formData.customerType}
                onChange={(e) => setFormData({ ...formData, customerType: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              >
                {CUSTOMER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Email</label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="orders@greenleaf.in"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Address</label>
            <textarea
              rows={2}
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="Street, city, state, PIN"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingCustomer ? 'Save Changes' : 'Create Customer'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={selectedDetails?.customer?.name || 'Customer Details'}
        subtitle="Contact details and previous order history"
        size="lg"
      >
        {detailLoading ? (
          <Loader label="Loading customer history..." />
        ) : (
          selectedDetails && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm">
                <div>
                  <p className="text-xs text-[#6B7280]">Phone</p>
                  <p className="font-medium text-[#111827]">{selectedDetails.customer.phone}</p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Email</p>
                  <p className="font-medium text-[#111827]">
                    {selectedDetails.customer.email || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Customer Type</p>
                  <p className="font-medium text-[#111827]">
                    {selectedDetails.customer.customerType}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#6B7280]">Address</p>
                  <p className="font-medium text-[#111827]">
                    {selectedDetails.customer.address || '—'}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2">
                  Previous Orders ({selectedDetails.orders?.length || 0})
                </h3>
                {!selectedDetails.orders?.length ? (
                  <p className="text-xs text-[#6B7280] py-4 text-center border border-dashed border-slate-200 rounded-xl">
                    No orders placed by this customer yet.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2.5">Order #</th>
                          <th className="px-4 py-2.5">Order Date</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5">Payment</th>
                          <th className="px-4 py-2.5 text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selectedDetails.orders.map((ord) => (
                          <tr key={ord._id}>
                            <td className="px-4 py-2.5 font-medium text-[#111827]">
                              {ord.orderNumber}
                            </td>
                            <td className="px-4 py-2.5 text-[#6B7280]">
                              {formatDate(ord.orderDate)}
                            </td>
                            <td className="px-4 py-2.5">{ord.status}</td>
                            <td className="px-4 py-2.5">{ord.paymentStatus}</td>
                            <td className="px-4 py-2.5 text-right font-semibold text-[#111827]">
                              {formatCurrency(ord.totalAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Customer"
        size="sm"
      >
        <p className="text-sm text-[#6B7280]">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-[#111827]">{deleteTarget?.name}</span>? Customers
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
