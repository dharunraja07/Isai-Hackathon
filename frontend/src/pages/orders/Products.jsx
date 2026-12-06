import { AlertCircle, ImagePlus, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency } from '../../utils/formatters';

const EMPTY_PRODUCT = {
  name: '',
  category: '',
  description: '',
  sellingPrice: '',
  unit: 'piece',
  image: '',
  isActive: true,
  materialRecipe: [],
};

export default function Products() {
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [formData, setFormData] = useState(EMPTY_PRODUCT);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let ignore = false;
    api
      .get('/products', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          category: category || undefined,
          isActive: activeFilter || undefined,
        },
      })
      .then((res) => {
        if (ignore) return;
        setProducts(res.data?.data?.products || []);
        setCategories(res.data?.data?.categories || []);
        setPagination(res.data?.data?.pagination || { page: 1, totalPages: 1, total: 0 });
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setError(err.response?.data?.message || 'Failed to load products.');
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, search, category, activeFilter, reloadKey]);

  useEffect(() => {
    let ignore = false;
    api
      .get('/materials', { params: { limit: 100 } })
      .then((res) => {
        if (!ignore) setMaterials(res.data?.data?.materials || []);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  const fetchProducts = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  function openCreateModal() {
    setEditingProduct(null);
    setFormData(EMPTY_PRODUCT);
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(product) {
    setEditingProduct(product);
    setFormData({
      name: product.name || '',
      category: product.category || '',
      description: product.description || '',
      sellingPrice: String(product.sellingPrice ?? ''),
      unit: product.unit || 'piece',
      image: product.image || '',
      isActive: product.isActive ?? true,
      materialRecipe: (product.materialRecipe || []).map((r) => ({
        material: r.material?._id || r.material || '',
        quantityPerUnit: String(r.quantityPerUnit ?? ''),
      })),
    });
    setFormError('');
    setFormOpen(true);
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setFormError('');
    try {
      const payload = new FormData();
      payload.append('image', file);
      const res = await api.post('/products/upload-image', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setFormData((prev) => ({ ...prev, image: res.data?.data?.imageUrl || '' }));
    } catch (err) {
      setFormError(err.response?.data?.message || 'Image upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        ...formData,
        sellingPrice: Number(formData.sellingPrice),
        materialRecipe: (formData.materialRecipe || [])
          .filter((r) => r.material && Number(r.quantityPerUnit) > 0)
          .map((r) => ({
            material: r.material,
            quantityPerUnit: Number(r.quantityPerUnit),
          })),
      };
      if (editingProduct) {
        await api.put(`/products/${editingProduct._id}`, payload);
        setFeedback({ type: 'success', text: 'Product updated successfully.' });
      } else {
        await api.post('/products', payload);
        setFeedback({ type: 'success', text: 'Product created successfully.' });
      }
      setFormOpen(false);
      fetchProducts();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/products/${deleteTarget._id}`);
      setFeedback({
        type: 'success',
        text: res.data?.message || 'Product removed.',
      });
      setDeleteTarget(null);
      fetchProducts();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Unable to delete product.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <MainLayout title="Products">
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
              placeholder="Search products by name or category..."
              className="sm:w-72"
            />
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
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
            <select
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            >
              <option value="">All Status</option>
              <option value="true">Active Only</option>
              <option value="false">Inactive Only</option>
            </select>
          </div>

          <Button onClick={openCreateModal} className="w-full lg:w-auto">
            <Plus className="w-4 h-4" />
            Add Product
          </Button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {loading ? (
            <Loader label="Loading products..." />
          ) : error ? (
            <div className="p-6 flex items-center gap-2 text-sm text-[#EF4444]">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
          ) : products.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#111827]">No products found</p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Add artisan products with selling prices and units to create orders.
              </p>
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-100">
                {products.map((product) => (
                  <div key={product._id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                            <Package className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-[#111827] truncate">{product.name}</p>
                          <p className="text-xs text-[#6B7280]">{product.category}</p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          product.isActive
                            ? 'bg-emerald-50 text-[#22C55E]'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {product.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div>
                        <p className="text-[#6B7280]">Selling Price</p>
                        <p className="font-semibold text-[#111827]">
                          {formatCurrency(product.sellingPrice)} / {product.unit}
                        </p>
                      </div>
                      <div>
                        <p className="text-[#6B7280]">Recipe Items</p>
                        <p className="font-semibold text-[#111827]">
                          {product.materialRecipe?.length || 0} material(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => openEditModal(product)}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(product)}
                        className="p-2 rounded-lg border border-slate-200 text-[#EF4444] hover:bg-red-50 cursor-pointer"
                        aria-label="Delete or deactivate product"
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
                      <th className="px-6 py-3">Product</th>
                      <th className="px-6 py-3">Category</th>
                      <th className="px-6 py-3">Selling Price</th>
                      <th className="px-6 py-3">Unit</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {products.map((product) => (
                      <tr key={product._id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3.5">
                          <div className="flex items-center gap-3">
                            {product.image ? (
                              <img
                                src={product.image}
                                alt={product.name}
                                className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                <Package className="w-5 h-5" />
                              </div>
                            )}
                            <div>
                              <p className="font-medium text-[#111827]">{product.name}</p>
                              {product.description && (
                                <p className="text-xs text-[#6B7280] max-w-xs truncate">
                                  {product.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280]">{product.category}</td>
                        <td className="px-6 py-3.5 font-semibold text-[#111827]">
                          {formatCurrency(product.sellingPrice)}
                        </td>
                        <td className="px-6 py-3.5 text-[#6B7280]">{product.unit}</td>
                        <td className="px-6 py-3.5">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              product.isActive
                                ? 'bg-emerald-50 text-[#22C55E]'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {product.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(product)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-slate-100 hover:text-[#111827] cursor-pointer"
                              title="Edit product"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(product)}
                              className="p-1.5 rounded-lg text-[#6B7280] hover:bg-red-50 hover:text-[#EF4444] cursor-pointer"
                              title="Delete or deactivate product"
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
        title={editingProduct ? 'Edit Product' : 'Add Product'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">Product Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="Handmade Cotton Bag"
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
                placeholder="Eco Bags"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-[#111827]">
                Selling Price (₹) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={formData.sellingPrice}
                onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="250"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#111827]">Unit *</label>
              <input
                type="text"
                required
                value={formData.unit}
                onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="bag / piece / kg"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Description</label>
            <textarea
              rows={2}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="mt-1 w-full px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              placeholder="Hand-stitched organic cotton tote bag..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#111827]">Product Image URL</label>
            <div className="mt-1 flex gap-2">
              <input
                type="url"
                value={formData.image}
                onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                placeholder="https://..."
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-[#111827] hover:bg-slate-50 cursor-pointer">
                <ImagePlus className="w-4 h-4 text-[#2563EB]" />
                {uploading ? 'Uploading...' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageUpload}
                  disabled={uploading}
                />
              </label>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <label className="block text-sm font-medium text-[#111827]">
                Material Recipe (Per {formData.unit || 'unit'})
              </label>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    materialRecipe: [
                      ...(prev.materialRecipe || []),
                      { material: '', quantityPerUnit: '' },
                    ],
                  }))
                }
              >
                <Plus className="w-3.5 h-3.5" />
                Add Material
              </Button>
            </div>
            {(formData.materialRecipe || []).length === 0 ? (
              <p className="text-xs text-[#6B7280]">
                Optional: link raw materials required to produce 1 {formData.unit || 'unit'}.
              </p>
            ) : (
              <div className="space-y-2">
                {formData.materialRecipe.map((entry, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-7">
                      <select
                        required
                        value={entry.material}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            materialRecipe: prev.materialRecipe.map((r, i) =>
                              i === idx ? { ...r, material: e.target.value } : r
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      >
                        <option value="">Select raw material...</option>
                        {materials.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name} ({m.unit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-4">
                      <input
                        type="number"
                        min="0.001"
                        step="0.001"
                        required
                        placeholder="Qty/unit"
                        value={entry.quantityPerUnit}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            materialRecipe: prev.materialRecipe.map((r, i) =>
                              i === idx ? { ...r, quantityPerUnit: e.target.value } : r
                            ),
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            materialRecipe: prev.materialRecipe.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 rounded-lg text-[#6B7280] hover:bg-red-50 hover:text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[#111827] cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
            />
            Product is active for new orders
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingProduct ? 'Save Changes' : 'Create Product'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete or Deactivate Product"
        size="sm"
      >
        <p className="text-sm text-[#6B7280]">
          Are you sure you want to remove{' '}
          <span className="font-semibold text-[#111827]">{deleteTarget?.name}</span>? If this
          product is already referenced in orders, it will be deactivated instead of deleted.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={handleDelete}>
            Confirm
          </Button>
        </div>
      </Modal>
    </MainLayout>
  );
}
