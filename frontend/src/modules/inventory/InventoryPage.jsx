import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, ClipboardCheck, PlusCircle, ClockAlert } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateTimeIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

export function InventoryPage({ embedded = false }) {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { t, productName, categoryName, unitCode } = useLanguage();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState('stock'); // stock | transactions | discrepancies
  const [overview, setOverview] = useState({ summary: {}, items: [] });
  const [transactions, setTransactions] = useState([]);
  const [discrepancies, setDiscrepancies] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(searchParams.get('lowStockOnly') === 'true');

  // Modals
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    productId: '',
    type: 'STOCK_IN',
    direction: 'IN',
    quantity: '10',
    location: 'MAIN_STORE',
    batchNumber: '',
    expiryDate: '',
    reason: '',
  });
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({ productId: '', batchId: '', quantity: '', toLocation: 'MAIN_STORE', reason: '' });
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileForm, setReconcileForm] = useState({ productId: '', physicalQty: '', reason: '' });
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (lowStockOnly) params.set('lowStockOnly', 'true');

      const [ovRes, txRes, discRes, batchRes] = await Promise.all([
        api.get(`/inventory/overview?${params.toString()}`),
        api.get('/inventory/transactions?limit=50'),
        api.get('/inventory/discrepancies'),
        api.get('/expiry/batches?status=ACTIVE'),
      ]);
      setOverview(ovRes.data.data);
      setTransactions(txRes.data.data || []);
      setDiscrepancies(discRes.data.data || []);
      setBatches(batchRes.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [lowStockOnly, search]);

  const handleAdjust = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/inventory/adjust', {
        ...adjustForm,
        productId: Number(adjustForm.productId),
        quantity: Number(adjustForm.quantity),
        expiryDate: adjustForm.expiryDate || null,
      });
      toast.success('Inventory updated and transaction recorded');
      setAdjustOpen(false);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/inventory/transfer', {
        ...transferForm,
        productId: Number(transferForm.productId),
        batchId: Number(transferForm.batchId),
        quantity: Number(transferForm.quantity),
      });
      toast.success('Stock transferred between locations');
      setTransferOpen(false);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReconcile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/inventory/reconcile', {
        productId: Number(reconcileForm.productId),
        physicalQty: Number(reconcileForm.physicalQty),
        reason: reconcileForm.reason,
      });
      toast.success(`Reconciled (variance: ${res.data.data.variance ?? 0})`);
      setReconcileOpen(false);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const stockColumns = [
    {
      key: 'name',
      label: 'Product',
      render: (r) => (
        <div>
          <div className="font-medium">{productName(r)}</div>
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{r.sku} · {categoryName(r.categoryName)}</div>
        </div>
      ),
    },
    {
      key: 'position',
      label: 'Position',
      render: (r) =>
        r.position ? (
          <Badge tone="neutral">{r.position}</Badge>
        ) : (
          <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>—</span>
        ),
    },
    {
      key: 'availableQty',
      label: 'Available',
      align: 'right',
      render: (r) => (
        <Badge tone={r.availableQty === 0 ? 'danger' : r.isLowStock ? 'warning' : 'success'}>
          {r.availableQty} {unitCode(r.unitCode)}
        </Badge>
      ),
    },
    { key: 'reservedQty', label: 'Reserved', align: 'right', mono: true },
    { key: 'expiredQty', label: 'Expired', align: 'right', mono: true },
    { key: 'minStockLevel', label: 'Min Level', align: 'right', mono: true },
    { key: 'costValuation', label: 'Cost Value', align: 'right', mono: true, render: (r) => formatINR(r.costValuation) },
    { key: 'retailValuation', label: 'Retail Value', align: 'right', mono: true, render: (r) => formatINR(r.retailValuation) },
  ];

  const txnColumns = [
    { key: 'createdAt', label: 'Date', mono: true, render: (r) => formatDateTimeIN(r.createdAt) },
    { key: 'product', label: 'Product', render: (r) => productName(r.product) || '—' },
    { key: 'type', label: 'Type', render: (r) => <Badge tone={Number(r.quantityChange) >= 0 ? 'success' : 'warning'}>{r.type}</Badge> },
    {
      key: 'quantityChange',
      label: 'Change',
      align: 'right',
      mono: true,
      render: (r) => (
        <span style={{ color: Number(r.quantityChange) >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
          {Number(r.quantityChange) >= 0 ? `+${Number(r.quantityChange)}` : Number(r.quantityChange)}
        </span>
      ),
    },
    { key: 'balanceAfter', label: 'Batch Bal', align: 'right', mono: true, render: (r) => Number(r.balanceAfter) },
    { key: 'location', label: 'Location' },
    { key: 'reason', label: 'Reason / Ref', render: (r) => r.reason || r.referenceType || '—' },
  ];

  return (
    <div className="space-y-4">
      {!embedded ? (
        <PageHeader
          breadcrumbs={[{ label: t('nav.groups.catalog') }, { label: t('nav.inventory') }]}
          title={t('inventory.title')}
          subtitle={t('inventory.subtitle')}
          actions={
            <>
              <Link to="/expiry">
                <Button variant="secondary" size="sm">
                  <ClockAlert className="h-3.5 w-3.5" /> {t('inventory.expiryWatchlist')}
                </Button>
              </Link>
              {hasPermission('inventory.adjust') && (
                <>
                  <Button variant="secondary" size="sm" onClick={() => setTransferOpen(true)}>
                    <ArrowLeftRight className="h-3.5 w-3.5" /> {t('inventory.transferStock')}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setReconcileOpen(true)}>
                    <ClipboardCheck className="h-3.5 w-3.5" /> {t('inventory.reconcile')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setAdjustForm((f) => ({ ...f, productId: overview.items[0]?.id || '' }));
                      setAdjustOpen(true);
                    }}
                  >
                    <PlusCircle className="h-3.5 w-3.5" /> {t('inventory.stockAdjustment')}
                  </Button>
                </>
              )}
            </>
          }
        />
      ) : (
        hasPermission('inventory.adjust') && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setTransferOpen(true)}>
              <ArrowLeftRight className="h-3.5 w-3.5" /> {t('inventory.transferStock')}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setReconcileOpen(true)}>
              <ClipboardCheck className="h-3.5 w-3.5" /> {t('inventory.reconcile')}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setAdjustForm((f) => ({ ...f, productId: overview.items[0]?.id || '' }));
                setAdjustOpen(true);
              }}
            >
              <PlusCircle className="h-3.5 w-3.5" /> {t('inventory.stockAdjustment')}
            </Button>
          </div>
        )
      )}

      {/* Valuation Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>{t('inventory.costValuation')}</div>
          <div className="font-mono-num text-lg font-bold mt-1">{formatINR(overview.summary.totalCostValuation)}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>{t('inventory.retailValuation')}</div>
          <div className="font-mono-num text-lg font-bold mt-1">{formatINR(overview.summary.totalRetailValuation)}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>{t('inventory.lowStockSkus')}</div>
          <div className="font-mono-num text-lg font-bold mt-1" style={{ color: 'var(--color-warning)' }}>{overview.summary.lowStockCount || 0}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>{t('inventory.outOfStockSkus')}</div>
          <div className="font-mono-num text-lg font-bold mt-1" style={{ color: 'var(--color-danger)' }}>{overview.summary.outOfStockCount || 0}</div>
        </div>
        <Link to="/expiry" className="erp-card p-3.5 block hover:-translate-y-0.5 transition-transform">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>{t('inventory.nearExpiry30d')}</div>
          <div className="font-mono-num text-lg font-bold mt-1" style={{ color: 'var(--color-danger)' }}>
            {batches.filter((b) => b.expiryDate && (new Date(b.expiryDate) - new Date()) / 86400000 <= 30).length} batches
          </div>
        </Link>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {[
            { id: 'stock', label: t('inventory.currentStock') },
            { id: 'transactions', label: t('inventory.movementHistory') },
            { id: 'discrepancies', label: t('inventory.discrepancyLog') },
          ].map((tb) => (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: tab === tb.id ? 'var(--color-active-bg)' : 'var(--color-surface)',
                color: tab === tb.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                borderColor: tab === tb.id ? 'var(--color-active-border)' : 'var(--color-border)',
              }}
            >
              {tb.label}
            </button>
          ))}
        </div>

        {tab === 'stock' && (
          <div className="flex items-center gap-2.5">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('inventory.filterStock')}
              className="rounded-md border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
            />
            <label className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
              />
              {t('inventory.lowStockOnly')}
            </label>
          </div>
        )}
      </div>

      {tab === 'stock' && <DataTable columns={stockColumns} rows={overview.items} loading={loading} />}
      {tab === 'transactions' && <DataTable columns={txnColumns} rows={transactions} loading={loading} />}
      {tab === 'discrepancies' && <DataTable columns={txnColumns} rows={discrepancies} loading={loading} />}

      {/* Stock Adjustment Modal */}
      <Modal open={adjustOpen} onClose={() => setAdjustOpen(false)} title="Record Stock Movement" size="md">
        <form onSubmit={handleAdjust} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Product *</label>
            <select
              required
              value={adjustForm.productId}
              onChange={(e) => setAdjustForm((f) => ({ ...f, productId: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="">Select product</option>
              {overview.items.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.availableQty} {p.unitCode})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Operation Type</label>
              <select
                value={adjustForm.type}
                onChange={(e) => setAdjustForm((f) => ({ ...f, type: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="STOCK_IN">Stock In (+)</option>
                <option value="STOCK_OUT">Stock Out (-)</option>
                <option value="DAMAGE">Damaged Goods (-)</option>
                <option value="ADJUSTMENT">Manual Adjustment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={adjustForm.quantity}
                onChange={(e) => setAdjustForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full rounded-md border px-3 py-2 font-mono-num"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
          </div>
          {adjustForm.type === 'ADJUSTMENT' && (
            <div>
              <label className="block text-xs font-medium mb-1">Adjustment Direction</label>
              <select
                value={adjustForm.direction}
                onChange={(e) => setAdjustForm((f) => ({ ...f, direction: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="IN">Increase (+)</option>
                <option value="OUT">Decrease (-)</option>
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Location</label>
              <select
                value={adjustForm.location}
                onChange={(e) => setAdjustForm((f) => ({ ...f, location: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="MAIN_STORE">Main Store</option>
                <option value="GODOWN">Godown</option>
                <option value="COLD_STORAGE">Cold Storage</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Expiry Date (if Stock In)</label>
              <input
                type="date"
                value={adjustForm.expiryDate}
                onChange={(e) => setAdjustForm((f) => ({ ...f, expiryDate: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Audit Reason *</label>
            <input
              required
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="e.g. Damaged during shelf restocking / Opening adjustment"
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAdjustOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Apply Adjustment</Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Transfer Stock Between Locations" size="md">
        <form onSubmit={handleTransfer} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Source Batch *</label>
            <select
              required
              value={transferForm.batchId}
              onChange={(e) => {
                const b = batches.find((x) => String(x.id) === e.target.value);
                setTransferForm((f) => ({
                  ...f,
                  batchId: e.target.value,
                  productId: b?.productId || '',
                }));
              }}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="">Select active batch</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.product?.name} · {b.batchNumber} ({b.location} · {Number(b.availableQty)} avail)
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Quantity *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={transferForm.quantity}
                onChange={(e) => setTransferForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full rounded-md border px-3 py-2 font-mono-num"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Destination</label>
              <select
                value={transferForm.toLocation}
                onChange={(e) => setTransferForm((f) => ({ ...f, toLocation: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="MAIN_STORE">Main Store</option>
                <option value="GODOWN">Godown</option>
                <option value="COLD_STORAGE">Cold Storage</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Note</label>
            <input
              value={transferForm.reason}
              onChange={(e) => setTransferForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Shelf replenishment"
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setTransferOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Confirm Transfer</Button>
          </div>
        </form>
      </Modal>

      {/* Reconciliation Modal */}
      <Modal open={reconcileOpen} onClose={() => setReconcileOpen(false)} title="Physical Stock Reconciliation" size="md">
        <form onSubmit={handleReconcile} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Product *</label>
            <select
              required
              value={reconcileForm.productId}
              onChange={(e) => setReconcileForm((f) => ({ ...f, productId: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="">Select product</option>
              {overview.items.map((p) => (
                <option key={p.id} value={p.id}>{p.name} (System: {p.availableQty})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Counted Physical Qty *</label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={reconcileForm.physicalQty}
              onChange={(e) => setReconcileForm((f) => ({ ...f, physicalQty: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Audit Reason *</label>
            <input
              required
              value={reconcileForm.reason}
              onChange={(e) => setReconcileForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Weekly physical shelf audit"
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReconcileOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Reconcile Stock</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
