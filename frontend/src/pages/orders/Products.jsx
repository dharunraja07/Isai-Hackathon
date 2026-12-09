
import {
  AlertCircle,
  Clock,
  Eye,
  ImagePlus,
  LayoutGrid,
  List,
  Package,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../../components/common/Button';
import FeedbackBanner from '../../components/common/FeedbackBanner';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import SearchBar from '../../components/common/SearchBar';
import MainLayout from '../../components/layout/MainLayout';
import api from '../../services/api';
import { formatCurrency } from '../../utils/formatters';
import { DEFAULT_PRODUCT_IMAGE, getProductImage } from '../../utils/productImages';

const EMPTY_PRODUCT = {
  name: '',
  sku: '',
  category: '',
  description: '',
  sellingPrice: '',
  unit: 'piece',
  estimatedProductionHours: '4',
  image: '',
  isActive: true,
  materialRecipe: [],
};

function computeFallbackSku(productsList = []) {
  let maxNum = 0;
  for (const item of productsList) {
    const match = item?.sku?.match(/^KTV-(\d+)$/i);
    const num = match ? Number.parseInt(match[1], 10) : 0;
    if (Number.isFinite(num) && num > maxNum) {
      maxNum = num;
    }
  }
  return `KTV-${String(maxNum + 1).padStart(3, '0')}`;
}

// Default placeholder image when product image is unavailable.
function ProductImage({ src, alt, className = '' }) {
  return (
    <img
      src={src || DEFAULT_PRODUCT_IMAGE}
      alt={alt}
      onError={(e) => {
        if (e.currentTarget.dataset.fallbackApplied) return;
        e.currentTarget.dataset.fallbackApplied = 'true';
        e.currentTarget.src = DEFAULT_PRODUCT_IMAGE;
      }}
      className={className}
    />
  );
}

export default function Products() {
  const [products, setProducts] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [categories, setCategories] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [viewMode, setViewMode] = useState('grid');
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

  const [detailProduct, setDetailProduct] = useState(null);
  const [activeGalleryIdx, setActiveGalleryIdx] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const skuTouchedRef = useRef(false);

  useEffect(() => {
    let ignore = false;
    api
      .get('/products', {
        params: {
          page,
          limit: 12,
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
    skuTouchedRef.current = false;
    const fallbackSku = computeFallbackSku(products);
    setEditingProduct(null);
    setFormData({ ...EMPTY_PRODUCT, sku: fallbackSku });
    setFormError('');
    setFormOpen(true);
    api
      .get('/products/next-sku')
      .then((res) => {
        const nextSku = res.data?.data?.sku;
        if (nextSku && !skuTouchedRef.current) {
          setFormData((prev) => ({ ...prev, sku: nextSku }));
        }
      })
      .catch(() => {});
  }

  function openEditModal(product) {
    skuTouchedRef.current = true;
    setEditingProduct(product);
    setFormData({
      name: product.name || '',
      sku: product.sku || '',
      category: product.category || '',
      description: product.description || '',
      sellingPrice: String(product.sellingPrice ?? ''),
      unit: product.unit || 'piece',
      estimatedProductionHours: String(product.estimatedProductionHours ?? 4),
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

  function openDetailModal(product) {
    setDetailProduct(product);
    setActiveGalleryIdx(0);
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
        estimatedProductionHours: Number(formData.estimatedProductionHours) || 4,
        materialRecipe: (formData.materialRecipe || [])
          .filter((r) => r.material && Number(r.quantityPerUnit) > 0)
          .map((r) => ({
            material: r.material,
            quantityPerUnit: Number(r.quantityPerUnit),
          })),
      };
      if (editingProduct) {
        await api.put(`/products/${editingProduct._id}`, payload);
        setFeedback({ type: 'success', text: 'Kottravai product updated successfully.' });
      } else {
        await api.post('/products', payload);
        setFeedback({ type: 'success', text: 'Kottravai product added to catalogue.' });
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

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]';

  const detailImages = detailProduct
    ? detailProduct.gallery?.length
      ? detailProduct.gallery
      : getProductImage(detailProduct)
        ? [getProductImage(detailProduct)]
        : []
    : [];

  return (
    <MainLayout title="Products">
      <div className="space-y-5">
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback({ type: '', text: '' })} />

        {/* Toolbar */}
        <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-4 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            <SearchBar
              value={search}
              onChange={(val) => {
                setSearch(val);
                setPage(1);
              }}
              placeholder="Search Kottravai products, SKU or craft..."
              className="sm:w-72"
            />

            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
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

            <select
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#FFFCF5] text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
            >
              <option value="">All Status</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E3D8C8] bg-[#F0E9DC] p-1">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                  viewMode === 'grid'
                    ? 'bg-[#FFFCF5] text-[#8B4513] shadow-sm'
                    : 'text-[#78716C] hover:text-[#292524]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Grid
              </button>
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
            </div>

            <Button onClick={openCreateModal} className="w-full sm:w-auto">
              <Plus className="w-4 h-4" />
              Add Product
            </Button>
          </div>
        </div>

        {/* Product Listing */}
        {loading ? (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-6 shadow-sm">
            <Loader label="Loading Kottravai product catalogue..." />
          </div>
        ) : error ? (
          <div className="bg-[#FFFCF5] border border-[#DC2626]/30 rounded-2xl p-6 flex items-center gap-2 text-sm text-[#DC2626]">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        ) : products.length === 0 ? (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl p-12 text-center shadow-sm">
            <Package className="w-10 h-10 text-[#D4A373] mx-auto" />
            <p className="mt-3 text-sm font-semibold text-[#292524]">No products found</p>
            <p className="mt-1 text-xs text-[#78716C]">
              Add a Kottravai craft item or adjust your category filter.
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {products.map((product) => (
              <div
                key={product._id}
                className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl overflow-hidden shadow-sm hover:border-[#D4A373] transition-all flex flex-col"
              >
                <div
                  onClick={() => openDetailModal(product)}
                  className="relative aspect-[4/3] bg-[#F0E9DC] cursor-pointer overflow-hidden group"
                >
                  <ProductImage
                    src={getProductImage(product)}
                    alt={product.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />

                  <span
                    className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-full text-[11px] font-semibold backdrop-blur-sm ${
                      product.isActive
                        ? 'bg-[#52796F] text-white'
                        : 'bg-[#292524]/75 text-[#FFFCF5]'
                    }`}
                  >
                    {product.isActive ? 'Active' : 'Inactive'}
                  </span>
                  {product.sku && (
                    <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-[#FFFCF5]/95 text-[#292524] border border-[#E3D8C8]">
                      {product.sku}
                    </span>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8B4513]">
                      {product.category}
                    </p>
                    <h3
                      onClick={() => openDetailModal(product)}
                      className="mt-0.5 text-sm font-bold text-[#292524] line-clamp-2 cursor-pointer hover:text-[#8B4513]"
                    >
                      {product.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#78716C] line-clamp-2">
                      {product.description}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between pt-2 border-t border-[#E3D8C8]">
                      <div>
                        <p className="text-base font-bold text-[#292524]">
                          {formatCurrency(product.sellingPrice)}
                        </p>
                        <p className="text-[11px] text-[#78716C]">per {product.unit}</p>
                      </div>
                      <div className="text-right">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            (product.finishedStock || 0) > 10
                              ? 'bg-[#52796F]/15 text-[#52796F]'
                              : 'bg-[#D97706]/15 text-[#D97706]'
                          }`}
                        >
                          Stock: {product.finishedStock ?? 0}
                        </span>
                        <p className="mt-0.5 text-[11px] text-[#78716C] flex items-center justify-end gap-1">
                          <Clock className="w-3 h-3" />
                          {product.estimatedProductionHours || 4}h craft
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => openDetailModal(product)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Details
                      </Button>
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        className="p-2 rounded-xl border border-[#E3D8C8] text-[#78716C] hover:text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                        aria-label="Edit product"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(product)}
                        className="p-2 rounded-xl border border-[#E3D8C8] text-[#78716C] hover:text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                        aria-label="Delete product"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F0E9DC] text-xs font-semibold uppercase tracking-wider text-[#78716C] border-b border-[#E3D8C8]">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Craft Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3D8C8]">
                  {products.map((product) => (
                    <tr key={product._id} className="hover:bg-[#F0E9DC]/40 transition-colors">
                      <td className="px-4 py-3">
                        <div
                          onClick={() => openDetailModal(product)}
                          className="flex items-center gap-3 cursor-pointer"
                        >
                          <ProductImage
                            src={getProductImage(product)}
                            alt={product.name}
                            className="w-11 h-11 rounded-xl object-cover border border-[#E3D8C8] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#292524] truncate max-w-xs hover:text-[#8B4513]">
                              {product.name}
                            </p>
                            <p className="text-xs text-[#78716C] truncate max-w-xs">
                              {product.materialRecipe?.length || 0} material input(s)
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-[#78716C]">
                        {product.sku || '—'}
                      </td>
                      <td className="px-4 py-3 text-[#292524]">{product.category}</td>
                      <td className="px-4 py-3 font-semibold text-[#292524]">
                        {formatCurrency(product.sellingPrice)}
                        <span className="text-xs font-normal text-[#78716C]"> / {product.unit}</span>
                      </td>
                      <td className="px-4 py-3 text-[#292524]">{product.finishedStock ?? 0}</td>
                      <td className="px-4 py-3 text-[#78716C]">
                        {product.estimatedProductionHours || 4} hrs
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            product.isActive
                              ? 'bg-[#52796F]/15 text-[#52796F]'
                              : 'bg-[#E3D8C8] text-[#78716C]'
                          }`}
                        >
                          {product.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openDetailModal(product)}
                            className="p-1.5 rounded-lg text-[#78716C] hover:text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            className="p-1.5 rounded-lg text-[#78716C] hover:text-[#8B4513] hover:bg-[#F0E9DC] cursor-pointer"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(product)}
                            className="p-1.5 rounded-lg text-[#78716C] hover:text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                            title="Delete"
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
          </div>
        )}

        {/* Pagination */}
        {pagination.totalPages > 1 && (
          <div className="bg-[#FFFCF5] border border-[#E3D8C8] rounded-2xl px-4 py-3 flex items-center justify-between text-xs text-[#78716C]">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} products)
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

      {/* Product Details Modal (Gallery + BOM + Craft Details) */}
      <Modal
        isOpen={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.name || 'Product Details'}
        size="lg"
      >
        {detailProduct && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div className="aspect-square rounded-2xl overflow-hidden border border-[#E3D8C8] bg-[#F0E9DC]">
                <ProductImage
                  src={detailImages[activeGalleryIdx] || ''}
                  alt={detailProduct.name}
                  className="w-full h-full object-cover"
                />
              </div>
              {detailImages.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {detailImages.map((imgUrl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveGalleryIdx(idx)}
                      className={`w-14 h-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                        idx === activeGalleryIdx ? 'border-[#8B4513]' : 'border-[#E3D8C8]'
                      }`}
                    >
                      <ProductImage
                        src={imgUrl}
                        alt={`${detailProduct.name} view ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F0E9DC] text-[#8B4513]">
                    {detailProduct.category}
                  </span>
                  {detailProduct.sku && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-[#F0E9DC] text-[#78716C]">
                      {detailProduct.sku}
                    </span>
                  )}
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      detailProduct.isActive
                        ? 'bg-[#52796F]/15 text-[#52796F]'
                        : 'bg-[#E3D8C8] text-[#78716C]'
                    }`}
                  >
                    {detailProduct.isActive ? 'Active Catalogue' : 'Inactive'}
                  </span>
                </div>
                <p className="mt-3 text-2xl font-bold text-[#292524]">
                  {formatCurrency(detailProduct.sellingPrice)}
                  <span className="text-xs font-normal text-[#78716C]"> / {detailProduct.unit}</span>
                </p>
                <p className="mt-2 text-sm text-[#78716C] leading-relaxed">
                  {detailProduct.description || 'Handcrafted by Kottravai rural women artisans.'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-[#F0E9DC]/70 border border-[#E3D8C8] rounded-2xl p-3.5 text-xs">
                <div>
                  <p className="text-[#78716C]">Finished Stock</p>
                  <p className="mt-0.5 text-sm font-bold text-[#292524]">
                    {detailProduct.finishedStock ?? 0} {detailProduct.unit}
                  </p>
                </div>
                <div>
                  <p className="text-[#78716C]">Estimated Craft Time</p>
                  <p className="mt-0.5 text-sm font-bold text-[#292524]">
                    {detailProduct.estimatedProductionHours || 4} hours / {detailProduct.unit}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#78716C] mb-2">
                  Required Raw Materials (Per {detailProduct.unit})
                </h4>
                {detailProduct.materialRecipe?.length ? (
                  <div className="space-y-2">
                    {detailProduct.materialRecipe.map((entry, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#FFFCF5] border border-[#E3D8C8] text-xs"
                      >
                        <span className="font-medium text-[#292524]">
                          {entry.material?.name || 'Raw Material'}
                        </span>
                        <span className="font-semibold text-[#8B4513]">
                          {entry.quantityPerUnit} {entry.material?.unit || 'units'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C]">No Bill of Materials linked yet.</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setDetailProduct(null)}>
                  Close
                </Button>
                <Button
                  onClick={() => {
                    const target = detailProduct;
                    setDetailProduct(null);
                    openEditModal(target);
                  }}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Product
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Product Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProduct ? 'Edit Kottravai Product' : 'Add Kottravai Product'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-xl bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#78716C] mb-1">Product Name</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Handcrafted Coconut Shell Coffee Mug Set"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">SKU</label>
              <input
                type="text"
                value={formData.sku}
                onChange={(e) => {
                  skuTouchedRef.current = true;
                  setFormData({ ...formData, sku: e.target.value });
                }}
                placeholder="KTV-021"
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
                placeholder="Coconut Shell Products"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Selling Price (INR)
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={formData.sellingPrice}
                onChange={(e) => setFormData({ ...formData, sellingPrice: e.target.value })}
                placeholder="899"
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
                placeholder="piece / set / box"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#78716C] mb-1">
                Est. Craft Time (Hours)
              </label>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={formData.estimatedProductionHours}
                onChange={(e) =>
                  setFormData({ ...formData, estimatedProductionHours: e.target.value })
                }
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#78716C] mb-1">Product Image</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E3D8C8] bg-[#F0E9DC] text-xs font-medium text-[#292524] hover:border-[#D4A373] cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[#8B4513]" />
                  {uploading ? 'Uploading...' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
                <input
                  type="text"
                  value={formData.image}
                  onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                  placeholder="/assets/products/ktv-001.webp"
                  className="flex-1 min-w-44 px-3 py-2 rounded-xl border border-[#E3D8C8] bg-white text-sm text-[#292524] focus:outline-none focus:ring-2 focus:ring-[#8B4513]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#78716C] mb-1">Description</label>
            <textarea
              rows={2}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Traditional craft dimensions, natural finish, and care details..."
              className={inputClass}
            />
          </div>

          <div className="border-t border-[#E3D8C8] pt-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#78716C]">
                Bill of Materials (Per Unit)
              </p>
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
              <p className="text-xs text-[#78716C]">
                Optional: link raw materials required to produce 1 {formData.unit || 'unit'}.
              </p>
            ) : (
              <div className="space-y-2">
                {formData.materialRecipe.map((entry, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-12 sm:col-span-7">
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
                        className={inputClass}
                      >
                        <option value="">Select raw material...</option>
                        {materials.map((m) => (
                          <option key={m._id} value={m._id}>
                            {m.name} ({m.unit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-10 sm:col-span-4">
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
                        className={inputClass}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            materialRecipe: prev.materialRecipe.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 rounded-lg text-[#78716C] hover:bg-[#DC2626]/10 hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[#292524] cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isActive}
              onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
              className="rounded border-[#E3D8C8] text-[#8B4513] focus:ring-[#8B4513]"
            />
            Product is active for new customer orders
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
        <p className="text-sm text-[#78716C]">
          Are you sure you want to remove{' '}
          <span className="font-semibold text-[#292524]">{deleteTarget?.name}</span>? If this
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
