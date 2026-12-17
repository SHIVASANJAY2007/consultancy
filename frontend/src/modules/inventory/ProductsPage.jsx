import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Upload, Download, Edit2, Trash2, Eye, Sparkles, LayoutGrid, List } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { getProductImageUrl } from '../../utils/productImages';

const EMPTY_FORM = {
  name: '',
  nameTa: '',
  sku: '',
  barcode: '',
  categoryId: '',
  brandId: '',
  unitId: '',
  description: '',
  purchasePrice: '',
  sellingPrice: '',
  mrp: '',
  taxRate: '5',
  hsnCode: '',
  position: '',
  minStockLevel: '10',
  imageUrl: '',
  trackExpiry: true,
  isActive: true,
  initialStock: '',
  stockQuantity: '',
  expiryDate: '',
  batchNumber: '',
  supplierId: '',
};

export function ProductsPage({ embedded = false }) {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { t, lang, productName, categoryName, brandName, unitCode } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [units, setUnits] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({ search: '', categoryId: '', brandId: '', page: 1 });
  const [formOpen, setFormOpen] = useState(searchParams.get('new') === '1');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('name,category,brand,unit,purchasePrice,sellingPrice,mrp,taxRate,minStockLevel\nSample Jaggery 1kg,Spices,Sri Murugan House,kg,55,70,80,5,10');
  const [importing, setImporting] = useState(false);

  const [viewMode, setViewMode] = useState(() => localStorage.getItem('products-view-mode') || 'table');
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDrafts, setBulkDrafts] = useState({});
  const [bulkSaving, setBulkSaving] = useState(false);

  const loadLookups = async () => {
    try {
      const [cRes, bRes, uRes, sRes] = await Promise.all([
        api.get('/categories'),
        api.get('/categories/brands/all'),
        api.get('/categories/units/all'),
        api.get('/suppliers?activeOnly=true'),
      ]);
      setCategories(cRes.data.data || []);
      setBrands(bRes.data.data || []);
      setUnits(uRes.data.data || []);
      setSuppliers(sRes.data.data || []);
    } catch {
      // handled on product load
    }
  };

  const loadProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(filters.page), limit: '20' });
      if (filters.search) params.set('search', filters.search);
      if (filters.categoryId) params.set('categoryId', filters.categoryId);
      if (filters.brandId) params.set('brandId', filters.brandId);
      const res = await api.get(`/products?${params.toString()}`);
      setProducts(res.data.data || []);
      setMeta(res.data.meta);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    if (searchParams.get('new') === '1' && categories.length > 0 && units.length > 0) {
      openCreate();
    }
  }, [searchParams, categories.length, units.length]);

  useEffect(() => {
    loadProducts();
  }, [filters]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0]?.id || '',
      unitId: units[0]?.id || '',
    });
    setFormOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name,
      nameTa: p.nameTa || '',
      sku: p.sku,
      barcode: p.barcode || '',
      categoryId: p.categoryId,
      brandId: p.brandId || '',
      unitId: p.unitId,
      description: p.description || '',
      purchasePrice: p.purchasePrice,
      sellingPrice: p.sellingPrice,
      mrp: p.mrp,
      taxRate: p.taxRate,
      hsnCode: p.hsnCode || '',
      position: p.position || '',
      minStockLevel: p.minStockLevel,
      imageUrl: p.imageUrl || '',
      trackExpiry: p.trackExpiry,
      isActive: p.isActive,
      initialStock: '',
      stockQuantity: String(p.availableStock ?? 0),
      expiryDate: p.nearestExpiryDate ? new Date(p.nearestExpiryDate).toISOString().slice(0, 10) : '',
      batchNumber: '',
      supplierId: p.suppliers?.[0]?.id ? String(p.suppliers[0].id) : '',
    });
    setFormOpen(true);
  };

  const handleGenerateSku = async () => {
    try {
      const res = await api.get(`/products/generate-sku?categoryId=${form.categoryId || 1}`);
      setForm((f) => ({ ...f, sku: res.data.data.sku }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        categoryId: Number(form.categoryId),
        brandId: form.brandId ? Number(form.brandId) : null,
        unitId: Number(form.unitId),
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        mrp: Number(form.mrp),
        taxRate: Number(form.taxRate),
        position: form.position?.trim() || null,
        minStockLevel: Number(form.minStockLevel),
        ...(form.sku?.trim() ? { sku: form.sku.trim() } : { sku: undefined }),
        ...(editing
          ? {
              stockQuantity: form.stockQuantity !== '' ? Number(form.stockQuantity) : undefined,
              expiryDate: form.expiryDate || null,
              supplierId: form.supplierId ? Number(form.supplierId) : null,
            }
          : {
              initialStock: form.initialStock ? Number(form.initialStock) : 0,
              expiryDate: form.expiryDate || null,
              batchNumber: form.batchNumber || null,
              supplierId: form.supplierId ? Number(form.supplierId) : null,
            }),
      };
      if (editing) {
        await api.put(`/products/${editing.id}`, payload);
        toast.success('Product updated');
      } else {
        await api.post('/products', payload);
        toast.success('Product created');
      }
      setFormOpen(false);
      setSearchParams({});
      loadProducts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/products/${deleteTarget.id}`);
      toast.success(res.data.message);
      setDeleteTarget(null);
      loadProducts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get('/products/export/csv', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'grozify-products.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    setImporting(true);
    try {
      const res = await api.post('/products/import/csv', { csvText });
      const { importedCount, failedCount } = res.data.data;
      toast.success(`Imported ${importedCount} products (${failedCount} failed)`);
      setImportOpen(false);
      loadProducts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const handleViewMode = (mode) => {
    setViewMode(mode);
    localStorage.setItem('products-view-mode', mode);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openBulkEditor = () => {
    const drafts = {};
    products
      .filter((p) => selectedIds.includes(p.id))
      .forEach((p) => {
        drafts[p.id] = {
          name: p.name,
          sellingPrice: String(p.sellingPrice),
          mrp: String(p.mrp),
          minStockLevel: String(p.minStockLevel),
        };
      });
    setBulkDrafts(drafts);
    setBulkOpen(true);
  };

  const handleBulkSave = async (e) => {
    e.preventDefault();
    setBulkSaving(true);
    try {
      const items = Object.entries(bulkDrafts).map(([productId, vals]) => ({
        productId: Number(productId),
        sellingPrice: Number(vals.sellingPrice),
        mrp: Number(vals.mrp),
        minStockLevel: Number(vals.minStockLevel),
      }));
      await api.post('/products/bulk-price', { items });
      toast.success(`Updated ${items.length} product(s)`);
      setBulkOpen(false);
      setSelectedIds([]);
      loadProducts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBulkSaving(false);
    }
  };

  const columns = [
    ...(hasPermission('products.write')
      ? [
          {
            key: 'select',
            label: '',
            render: (r) => (
              <input
                type="checkbox"
                checked={selectedIds.includes(r.id)}
                onChange={() => toggleSelect(r.id)}
                aria-label={`Select ${r.name}`}
              />
            ),
          },
        ]
      : []),
    {
      key: 'name',
      label: t('products.productCol'),
      render: (r) => (
        <div className="flex items-center gap-2.5 min-w-[210px]">
          <img
            src={getProductImageUrl(r)}
            alt={productName(r)}
            className="w-10 h-8 rounded object-cover border shrink-0"
            style={{ borderColor: 'var(--color-border)' }}
          />
          <div className="min-w-0">
            <Link to={`/products/${r.id}`} className="font-medium hover:underline block truncate" style={{ color: 'var(--color-ink)' }}>
              {productName(r)}
            </Link>
            <div className="font-mono-num text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
              {r.sku} {r.barcode ? `· ${r.barcode}` : ''}
              {r.suppliers?.length > 0 ? ` · ${r.suppliers[0].businessName}` : ''}
            </div>
          </div>
        </div>
      ),
    },
    { key: 'category', label: t('products.categoryCol'), render: (r) => categoryName(r.category) || '—' },
    { key: 'brand', label: t('products.brandCol'), render: (r) => brandName(r.brand) || '—' },
    { key: 'purchasePrice', label: t('products.costCol'), align: 'right', mono: true, render: (r) => formatINR(r.purchasePrice) },
    { key: 'sellingPrice', label: t('products.sellingCol'), align: 'right', mono: true, render: (r) => formatINR(r.sellingPrice) },
    { key: 'taxRate', label: t('products.gstCol'), align: 'right', mono: true, render: (r) => `${r.taxRate}%` },
    {
      key: 'position',
      label: t('products.positionCol'),
      render: (r) =>
        r.position ? (
          <Badge tone="neutral">{r.position}</Badge>
        ) : (
          <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>—</span>
        ),
    },
    {
      key: 'nearestExpiryDate',
      label: t('products.expiryCol'),
      render: (r) => {
        if (!r.nearestExpiryDate) return <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>—</span>;
        const days = Math.ceil((new Date(r.nearestExpiryDate) - new Date()) / 86400000);
        const tone = days <= 0 ? 'danger' : days <= 30 ? 'warning' : 'neutral';
        return <Badge tone={tone}>{formatDateIN(r.nearestExpiryDate)}</Badge>;
      },
    },
    {
      key: 'availableStock',
      label: t('products.stockCol'),
      align: 'right',
      render: (r) => (
        <Badge tone={r.availableStock === 0 ? 'danger' : r.isLowStock ? 'warning' : 'success'}>
          {r.availableStock} {unitCode(r.unit)}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <Link to={`/products/${r.id}`}>
            <Button variant="ghost" size="sm" aria-label="View details">
              <Eye className="h-3.5 w-3.5" />
            </Button>
          </Link>
          {hasPermission('products.write') && (
            <>
              <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label="Edit product">
                <Edit2 className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(r)} aria-label="Delete product">
                <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--color-danger)' }} />
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {!embedded ? (
        <PageHeader
          breadcrumbs={[{ label: t('nav.groups.catalog') }, { label: t('nav.products') }]}
          title={t('products.title')}
          subtitle={t('products.subtitle')}
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" /> {t('products.exportCsv')}
              </Button>
              {hasPermission('products.write') && (
                <>
                  <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                    <Upload className="h-3.5 w-3.5" /> {t('products.importCsv')}
                  </Button>
                  <Button size="sm" onClick={openCreate}>
                    <Plus className="h-3.5 w-3.5" /> {t('products.addProduct')}
                  </Button>
                </>
              )}
            </>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {t('products.subtitle')}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" /> {t('products.exportCsv')}
            </Button>
            {hasPermission('products.write') && (
              <>
                <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
                  <Upload className="h-3.5 w-3.5" /> {t('products.importCsv')}
                </Button>
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-3.5 w-3.5" /> {t('products.addProduct')}
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="erp-card p-3 flex flex-wrap gap-2.5">
        <input
          type="search"
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
          placeholder={t('products.searchPlaceholder')}
          className="flex-1 min-w-[200px] rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--color-border-strong)' }}
        />
        <select
          value={filters.categoryId}
          onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value, page: 1 }))}
          className="rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--color-border-strong)' }}
        >
          <option value="">{t('products.allCategories')}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{categoryName(c)}</option>
          ))}
        </select>
        <select
          value={filters.brandId}
          onChange={(e) => setFilters((f) => ({ ...f, brandId: e.target.value, page: 1 }))}
          className="rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--color-border-strong)' }}
        >
          <option value="">{t('products.allBrands')}</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{brandName(b)}</option>
          ))}
        </select>

        <div className="inline-flex rounded-lg border overflow-hidden ml-auto" style={{ borderColor: 'var(--color-border)' }}>
          <button
            type="button"
            onClick={() => handleViewMode('table')}
            className="px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: viewMode === 'table' ? 'var(--color-active-bg)' : 'var(--color-surface)',
              color: viewMode === 'table' ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
            }}
          >
            <List className="h-3.5 w-3.5" /> Table
          </button>
          <button
            type="button"
            onClick={() => handleViewMode('grid')}
            className="px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{
              backgroundColor: viewMode === 'grid' ? 'var(--color-active-bg)' : 'var(--color-surface)',
              color: viewMode === 'grid' ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
            }}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Grid
          </button>
        </div>
      </div>

      {selectedIds.length > 0 && hasPermission('products.write') && (
        <div
          className="erp-card-dark p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <span className="font-semibold">
            {selectedIds.length} product(s) selected
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setSelectedIds([])}>
              Clear Selection
            </Button>
            <Button size="sm" onClick={openBulkEditor}>
              <Edit2 className="h-3.5 w-3.5" /> Bulk Edit Prices &amp; Min Stock
            </Button>
          </div>
        </div>
      )}

      {viewMode === 'grid' && !loading && !error ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {products.map((p) => (
            <div key={p.id} className="erp-card p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="relative rounded-lg overflow-hidden border mb-2.5" style={{ borderColor: 'var(--color-border)' }}>
                  <img
                    src={getProductImageUrl(p)}
                    alt={productName(p)}
                    className="w-full h-28 object-cover"
                  />
                  <div className="absolute top-1.5 right-1.5">
                    <Badge tone={p.availableStock === 0 ? 'danger' : p.isLowStock ? 'warning' : 'success'}>
                      {p.availableStock} {unitCode(p.unit)}
                    </Badge>
                  </div>
                </div>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                  {categoryName(p.category) || (lang === 'ta' ? 'வகை இல்லை' : 'Uncategorized')}
                </span>
                <Link to={`/products/${p.id}`} className="block font-semibold text-sm mt-0.5 hover:underline">
                  {productName(p)}
                </Link>
                <div className="font-mono-num text-[11px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
                  {p.sku} · GST {p.taxRate}%{p.position ? ` · ${p.position}` : ''}
                </div>
              </div>
              <div className="flex items-center justify-between pt-2.5 border-t" style={{ borderColor: 'var(--color-border)' }}>
                <div>
                  <div className="font-mono-num text-sm font-bold">{formatINR(p.sellingPrice)}</div>
                  <div className="font-mono-num text-[11px] line-through" style={{ color: 'var(--color-ink-muted)' }}>
                    MRP {formatINR(p.mrp)}
                  </div>
                </div>
                {hasPermission('products.write') && (
                  <Button variant="secondary" size="sm" onClick={() => openEdit(p)}>
                    <Edit2 className="h-3.5 w-3.5" /> Edit
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={products}
          loading={loading}
          error={error}
          onRetry={loadProducts}
          meta={meta}
          onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
        />
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add New Product'}
        size="lg"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Product Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tamil Name (தமிழ் பெயர் - Optional)</label>
            <input
              placeholder="எ.கா. பொன்னி அரிசி 5 கிலோ"
              value={form.nameTa}
              onChange={(e) => setForm((f) => ({ ...f, nameTa: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">SKU</label>
            <div className="flex gap-1.5">
              <input
                value={form.sku}
                onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                placeholder="Auto-generated if blank"
                className="flex-1 rounded-md border px-3 py-2 font-mono-num"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
              <Button variant="secondary" size="sm" onClick={handleGenerateSku}>
                <Sparkles className="h-3.5 w-3.5" /> Gen
              </Button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Barcode (EAN/UPC)</label>
            <input
              value={form.barcode}
              onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Category *</label>
            <select
              required
              value={form.categoryId}
              onChange={(e) => setForm((f) => ({ ...f, categoryId: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="">Select category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Brand</label>
            <select
              value={form.brandId}
              onChange={(e) => setForm((f) => ({ ...f, brandId: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="">Unbranded</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Unit *</label>
            <select
              required
              value={form.unitId}
              onChange={(e) => setForm((f) => ({ ...f, unitId: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              {units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.shortCode})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Min Stock Alert Level *</label>
            <input
              type="number"
              min="0"
              required
              value={form.minStockLevel}
              onChange={(e) => setForm((f) => ({ ...f, minStockLevel: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Purchase Cost (₹) *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={form.purchasePrice}
              onChange={(e) => setForm((f) => ({ ...f, purchasePrice: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Selling Price (₹) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={form.sellingPrice}
              onChange={(e) => setForm((f) => ({ ...f, sellingPrice: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">MRP (₹) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={form.mrp}
              onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">GST Rate (%)</label>
            <select
              value={form.taxRate}
              onChange={(e) => setForm((f) => ({ ...f, taxRate: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              {[0, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}% GST</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">{t('products.positionLabel')}</label>
            <input
              placeholder={t('products.positionPlaceholder')}
              value={form.position}
              onChange={(e) => setForm((f) => ({ ...f, position: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="sm:col-span-2 flex items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.trackExpiry}
                onChange={(e) => setForm((f) => ({ ...f, trackExpiry: e.target.checked }))}
              />
              Track Batch Expiry (FEFO)
            </label>
            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              />
              Active for Sale
            </label>
          </div>
          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg border" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
            <div className="sm:col-span-2 text-xs font-semibold">
              {editing ? 'Update Stock Quantity, Expiry & Primary Supplier' : t('products.initialSection')}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                {editing ? 'Available Stock Quantity' : t('products.openingStockQty')}
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                placeholder="0"
                value={editing ? form.stockQuantity : form.initialStock}
                onChange={(e) =>
                  setForm((f) =>
                    editing
                      ? { ...f, stockQuantity: e.target.value }
                      : { ...f, initialStock: e.target.value }
                  )
                }
                className="w-full rounded-md border px-3 py-2 font-mono-num"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t('products.expiryDate')}</label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm((f) => ({ ...f, expiryDate: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
            {!editing && (
              <div>
                <label className="block text-xs font-medium mb-1">{t('products.batchNumber')}</label>
                <input
                  placeholder="Auto-generated if blank"
                  value={form.batchNumber}
                  onChange={(e) => setForm((f) => ({ ...f, batchNumber: e.target.value }))}
                  className="w-full rounded-md border px-3 py-2 font-mono-num"
                  style={{ borderColor: 'var(--color-border-strong)' }}
                />
              </div>
            )}
            <div className={editing ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-medium mb-1">{t('products.supplier')}</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm((f) => ({ ...f, supplierId: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="">{t('products.selectSupplier')}</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.businessName}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Custom Product Image URL or Upload (Optional)</label>
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  placeholder="Leave blank for automatic product artwork, or paste image URL..."
                  value={form.imageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  className="flex-1 min-w-[200px] rounded-md border px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--color-border-strong)' }}
                />
                <label className="inline-flex items-center px-3 py-2 rounded-md border text-xs font-medium cursor-pointer hover:bg-[var(--color-surface-hover)]" style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border-strong)' }}>
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setForm((f) => ({ ...f, imageUrl: String(reader.result || '') }));
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>{editing ? 'Save Changes' : 'Create Product'}</Button>
          </div>
        </form>
      </Modal>

      {/* CSV Import Modal */}
      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import Products from CSV" size="md">
        <form onSubmit={handleImportCsv} className="space-y-3">
          <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            Paste CSV rows with headers: <code>name,category,brand,unit,purchasePrice,sellingPrice,mrp,taxRate,minStockLevel,position</code>
          </p>
          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded-md border p-2.5 text-xs font-mono-num"
            style={{ borderColor: 'var(--color-border-strong)' }}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button type="submit" loading={importing}>Import Rows</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete or Archive Product"
        message={`Remove "${deleteTarget?.name}"? Products with existing sales or purchase history will be safely archived instead of deleted.`}
        confirmLabel="Proceed"
        loading={deleting}
      />

      {/* Bulk Price & Threshold Editor */}
      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title="Bulk Edit Prices & Minimum Stock" size="lg">
        <form onSubmit={handleBulkSave} className="space-y-4 text-xs">
          <div className="overflow-x-auto border rounded-lg" style={{ borderColor: 'var(--color-border)' }}>
            <table className="w-full text-left">
              <thead style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--color-border)' }}>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2">Selling Price (₹)</th>
                  <th className="px-3 py-2">MRP (₹)</th>
                  <th className="px-3 py-2">Min Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                {Object.entries(bulkDrafts).map(([id, vals]) => (
                  <tr key={id}>
                    <td className="px-3 py-2 font-medium">{vals.name}</td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={vals.sellingPrice}
                        onChange={(e) =>
                          setBulkDrafts((d) => ({ ...d, [id]: { ...d[id], sellingPrice: e.target.value } }))
                        }
                        className="w-24 rounded border px-2 py-1 font-mono-num"
                        style={{ borderColor: 'var(--color-border-strong)' }}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={vals.mrp}
                        onChange={(e) =>
                          setBulkDrafts((d) => ({ ...d, [id]: { ...d[id], mrp: e.target.value } }))
                        }
                        className="w-24 rounded border px-2 py-1 font-mono-num"
                        style={{ borderColor: 'var(--color-border-strong)' }}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        required
                        value={vals.minStockLevel}
                        onChange={(e) =>
                          setBulkDrafts((d) => ({ ...d, [id]: { ...d[id], minStockLevel: e.target.value } }))
                        }
                        className="w-20 rounded border px-2 py-1 font-mono-num"
                        style={{ borderColor: 'var(--color-border-strong)' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button type="submit" loading={bulkSaving}>Apply Bulk Update</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
