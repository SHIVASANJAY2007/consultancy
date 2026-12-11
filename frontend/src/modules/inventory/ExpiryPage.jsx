import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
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

export function ExpiryPage({ embedded = false }) {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { productName, unitCode } = useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('expired'); // expired | w7 | w15 | w30 | wastage

  const [disposeTarget, setDisposeTarget] = useState(null);
  const [disposeForm, setDisposeForm] = useState({ action: 'DISCARD', reason: 'Expired on shelf' });
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/expiry/dashboard');
      setData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDispose = async (e) => {
    e.preventDefault();
    if (!disposeTarget) return;
    setSubmitting(true);
    try {
      await api.post(`/expiry/batches/${disposeTarget.id}/dispose`, disposeForm);
      toast.success('Batch updated and wastage recorded');
      setDisposeTarget(null);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const batchColumns = [
    {
      key: 'product',
      label: 'Product & Batch',
      render: (r) => (
        <div>
          <div className="font-medium">{productName(r.product)}</div>
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {r.batchNumber} · {r.supplier?.businessName || 'Direct'}
          </div>
        </div>
      ),
    },
    { key: 'expiryDate', label: 'Expiry Date', mono: true, render: (r) => formatDateIN(r.expiryDate) },
    {
      key: 'daysLeft',
      label: 'Window',
      render: (r) => (
        <Badge tone={r.daysLeft <= 0 ? 'danger' : r.daysLeft <= 7 ? 'danger' : r.daysLeft <= 15 ? 'warning' : 'info'}>
          {r.daysLeft <= 0 ? `Expired (${Math.abs(r.daysLeft)}d ago)` : `${r.daysLeft} days left`}
        </Badge>
      ),
    },
    { key: 'availableQty', label: 'Qty', align: 'right', mono: true, render: (r) => `${r.availableQty} ${unitCode(r.product?.unit)}` },
    { key: 'costValue', label: 'Cost Value', align: 'right', mono: true, render: (r) => formatINR(r.costValue) },
    {
      key: 'recommendedDiscountPct',
      label: 'FEFO Clearance Suggestion',
      render: (r) =>
        r.recommendedDiscountPct > 0 ? (
          <Badge tone="accent">{r.recommendedDiscountPct}% Discount Suggested</Badge>
        ) : (
          <Badge tone="danger">Do Not Sell — Discard / Return</Badge>
        ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (r) =>
        hasPermission('expiry.manage') && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setDisposeTarget(r);
              setDisposeForm({ action: 'DISCARD', reason: r.daysLeft <= 0 ? 'Expired batch discarded' : 'Damaged / returning to supplier' });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Dispose / Return
          </Button>
        ),
    },
  ];

  const rowsMap = {
    expired: data?.expired || [],
    w7: data?.within7Days || [],
    w15: data?.within15Days || [],
    w30: data?.within30Days || [],
  };

  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          breadcrumbs={[{ label: 'Operations' }, { label: 'Expiry Management' }]}
          title="Batch Expiry & FEFO Control"
          subtitle="First Expired, First Out (FEFO) batch tracking, clearance recommendations, and wastage valuation."
        />
      )}

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Expired Batches</div>
            <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--color-danger)' }}>
              {data.summary.expiredCount}
            </div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Expiring ≤ 7 Days</div>
            <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--color-danger)' }}>
              {data.summary.within7DaysCount}
            </div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Expiring 8–15 Days</div>
            <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--color-warning)' }}>
              {data.summary.within15DaysCount}
            </div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Expiring 16–30 Days</div>
            <div className="font-mono-num text-xl font-bold mt-1">{data.summary.within30DaysCount}</div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Expired + Wastage Value</div>
            <div className="font-mono-num text-lg font-bold mt-1">
              {formatINR(data.summary.activeExpiredStockValue + data.summary.historicalWastageValue)}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'expired', label: `Expired (${data?.expired?.length || 0})` },
          { id: 'w7', label: `Within 7 Days (${data?.within7Days?.length || 0})` },
          { id: 'w15', label: `Within 15 Days (${data?.within15Days?.length || 0})` },
          { id: 'w30', label: `Within 30 Days (${data?.within30Days?.length || 0})` },
          { id: 'wastage', label: `Wastage Log (${data?.wastageHistory?.length || 0})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tab === t.id ? 'var(--color-active-bg)' : 'var(--color-surface)',
              color: tab === t.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              borderColor: tab === t.id ? 'var(--color-active-border)' : 'var(--color-border)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'wastage' ? (
        <DataTable
          loading={loading}
          rows={data?.wastageHistory || []}
          columns={[
            { key: 'createdAt', label: 'Date', mono: true, render: (r) => formatDateIN(r.createdAt) },
            { key: 'product', label: 'Product', render: (r) => r.product?.name },
            { key: 'batch', label: 'Batch', mono: true, render: (r) => r.batch?.batchNumber },
            { key: 'quantityChange', label: 'Discarded Qty', align: 'right', mono: true, render: (r) => Math.abs(Number(r.quantityChange)) },
            { key: 'wastage', label: 'Wastage Cost', align: 'right', mono: true, render: (r) => formatINR(Math.abs(Number(r.quantityChange)) * Number(r.unitCost || 0)) },
            { key: 'reason', label: 'Reason' },
          ]}
        />
      ) : (
        <DataTable
          loading={loading}
          rows={rowsMap[tab] || []}
          columns={batchColumns}
          emptyTitle="No batches in this expiry window"
          emptyDescription="FEFO batch monitoring is clear for this time horizon."
        />
      )}

      <Modal
        open={Boolean(disposeTarget)}
        onClose={() => setDisposeTarget(null)}
        title={`Dispose Batch ${disposeTarget?.batchNumber || ''}`}
        subtitle={disposeTarget?.product?.name}
        size="sm"
      >
        <form onSubmit={handleDispose} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Action</label>
            <select
              value={disposeForm.action}
              onChange={(e) => setDisposeForm((f) => ({ ...f, action: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="DISCARD">Discard as Expired Wastage</option>
              <option value="RETURN_TO_SUPPLIER">Return to Supplier</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reason *</label>
            <input
              required
              value={disposeForm.reason}
              onChange={(e) => setDisposeForm((f) => ({ ...f, reason: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDisposeTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={submitting}>Confirm</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
