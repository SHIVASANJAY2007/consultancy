import { useEffect, useState } from 'react';
import { Plus, Edit2, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatINR } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable } from '../../components/ui/DataTable';

export function CategoriesPage({ embedded = false }) {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [saving, setSaving] = useState(false);

  const [brandName, setBrandName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, bRes] = await Promise.all([api.get('/categories'), api.get('/categories/brands/all')]);
      setCategories(cRes.data.data || []);
      setBrands(bRes.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/categories/${editing.id}`, form);
        toast.success('Category updated');
      } else {
        await api.post('/categories', form);
        toast.success('Category created');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/categories/${deleteTarget.id}`);
      toast.success('Category deleted');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAddBrand = async (e) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    try {
      await api.post('/categories/brands', { name: brandName.trim() });
      toast.success('Brand added');
      setBrandName('');
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Category',
      render: (r) => (
        <div>
          <div className="font-medium">{r.name}</div>
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>{r.description || '—'}</div>
        </div>
      ),
    },
    { key: 'productCount', label: 'Products', align: 'right', render: (r) => <Badge tone="neutral">{r.productCount} SKUs</Badge> },
    { key: 'totalUnitsSold', label: 'Units Sold', align: 'right', mono: true },
    { key: 'totalSalesRevenue', label: 'Category Sales', align: 'right', mono: true, render: (r) => formatINR(r.totalSalesRevenue) },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) =>
        hasPermission('categories.write') && (
          <div className="inline-flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditing(r);
                setForm({ name: r.name, description: r.description || '' });
                setModalOpen(true);
              }}
            >
              <Edit2 className="h-3.5 w-3.5" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(r)}>
              <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--color-danger)' }} />
            </Button>
          </div>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      {!embedded ? (
        <PageHeader
          breadcrumbs={[{ label: 'Catalog' }, { label: 'Categories & Brands' }]}
          title="Category Management"
          subtitle="Organize grocery departments, monitor category-wise sales performance, and manage brands."
          actions={
            hasPermission('categories.write') && (
              <Button
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setForm({ name: '', description: '' });
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Category
              </Button>
            )
          }
        />
      ) : (
        hasPermission('categories.write') && (
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setForm({ name: '', description: '' });
                setModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add Category
            </Button>
          </div>
        )
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8">
          <DataTable columns={columns} rows={categories} loading={loading} />
        </div>

        <div className="xl:col-span-4 erp-card p-4 space-y-4">
          <h2 className="text-sm font-semibold">Registered Brands ({brands.length})</h2>
          {hasPermission('categories.write') && (
            <form onSubmit={handleAddBrand} className="flex gap-2">
              <input
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="New brand name..."
                className="flex-1 rounded-md border px-2.5 py-1.5 text-xs"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
              <Button type="submit" size="sm">Add</Button>
            </form>
          )}
          <div className="flex flex-wrap gap-1.5">
            {brands.map((b) => (
              <Badge key={b.id} tone="neutral">
                {b.name} ({b._count?.products || 0})
              </Badge>
            ))}
          </div>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Category' : 'New Category'} size="sm">
        <form onSubmit={handleSave} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Category Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Category</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Category"
        message={`Delete category "${deleteTarget?.name}"? Only unused categories with zero products can be removed.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
