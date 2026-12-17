import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Eye, FileDown, RotateCcw, Ban, Printer, Mic } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateTimeIN } from '../../utils/formatters';
import { downloadSaleInvoicePdf } from '../../utils/exportUtils';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

export function SalesPage({ embedded = false }) {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { t, productName } = useLanguage();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [sales, setSales] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    channel: '',
    paymentMethod: '',
    startDate: '',
    endDate: '',
    page: 1,
  });

  const [detail, setDetail] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnForm, setReturnForm] = useState({ refundMethod: 'CASH', reason: '', items: [] });
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadSales = async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ page: String(filters.page), limit: '20' });
      if (filters.search) p.set('search', filters.search);
      if (filters.channel) p.set('channel', filters.channel);
      if (filters.paymentMethod) p.set('paymentMethod', filters.paymentMethod);
      if (filters.startDate) p.set('startDate', filters.startDate);
      if (filters.endDate) p.set('endDate', filters.endDate);

      const res = await api.get(`/pos/sales?${p.toString()}`);
      setSales(res.data.data || []);
      setMeta(res.data.meta);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSales();
  }, [filters]);

  const openDetail = async (id) => {
    try {
      const res = await api.get(`/pos/sales/${id}`);
      setDetail(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const downloadPdf = async (sale) => {
    try {
      await downloadSaleInvoicePdf(sale.id, sale.invoiceNumber);
    } catch {
      toast.error('Failed to download invoice PDF');
    }
  };

  const openReturn = async (saleId) => {
    try {
      const res = await api.get(`/pos/sales/${saleId}`);
      const sale = res.data.data;
      setReturnTarget(sale);
      setReturnForm({
        refundMethod: 'CASH',
        reason: 'Customer return',
        items: sale.items.map((it) => ({
          saleItemId: it.id,
          name: it.product?.name,
          maxQty: Number(it.quantity),
          quantity: 0,
          restockable: true,
        })),
      });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    const chosen = returnForm.items.filter((i) => Number(i.quantity) > 0);
    if (!chosen.length) {
      toast.error('Specify return quantity for at least one item.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/pos/sales/${returnTarget.id}/returns`, {
        refundMethod: returnForm.refundMethod,
        reason: returnForm.reason,
        items: chosen.map((c) => ({
          saleItemId: c.saleItemId,
          quantity: Number(c.quantity),
          restockable: c.restockable,
        })),
      });
      toast.success('Return processed and stock restored');
      setReturnTarget(null);
      loadSales();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`/pos/sales/${cancelTarget.id}/cancel`, { reason: cancelReason });
      toast.success('Sale cancelled and stock restored');
      setCancelTarget(null);
      setCancelReason('');
      loadSales();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'invoiceNumber',
      label: 'Invoice #',
      mono: true,
      render: (r) => (
        <div>
          <div className="font-semibold">{r.invoiceNumber}</div>
          <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{formatDateTimeIN(r.createdAt)}</div>
        </div>
      ),
    },
    { key: 'customer', label: 'Customer', render: (r) => r.customer?.fullName || 'Walk-in' },
    { key: 'channel', label: 'Channel', render: (r) => <Badge tone={r.channel === 'ONLINE' ? 'accent' : 'neutral'}>{r.channel === 'ONLINE' ? t('billing.onlineChannel') : t('billing.offlineChannel')}</Badge> },
    {
      key: 'payments',
      label: 'Payment',
      render: (r) => (r.payments || []).map((p) => p.method).join(' + '),
    },
    { key: 'totalAmount', label: 'Total', align: 'right', mono: true, render: (r) => formatINR(r.totalAmount) },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <Badge tone={r.status === 'COMPLETED' ? 'success' : r.status === 'CANCELLED' ? 'danger' : 'warning'}>
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => openDetail(r.id)} title="View Invoice">
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {r.status !== 'CANCELLED' && (
            <Button variant="ghost" size="sm" onClick={() => navigate(`/picking/${r.id}`)} title="SMS Voice Picking">
              <Mic className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => downloadPdf(r)} title="Download PDF">
            <FileDown className="h-3.5 w-3.5" />
          </Button>
          {r.status !== 'CANCELLED' && r.status !== 'RETURNED' && hasPermission('sales.return') && (
            <Button variant="ghost" size="sm" onClick={() => openReturn(r.id)} title="Return / Refund">
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          )}
          {r.status === 'COMPLETED' && hasPermission('sales.cancel') && (
            <Button variant="ghost" size="sm" onClick={() => setCancelTarget(r)} title="Cancel Sale">
              <Ban className="h-3.5 w-3.5" style={{ color: 'var(--color-danger)' }} />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          breadcrumbs={[{ label: t('nav.groups.operations') }, { label: t('nav.sales') }]}
          title={t('billing.salesTitle')}
          subtitle={t('billing.salesSub')}
        />
      )}

      <div className="erp-card p-3 flex flex-wrap gap-2.5">
        <input
          type="search"
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
          placeholder="Search invoice # or customer..."
          className="flex-1 min-w-[180px] rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--color-border-strong)' }}
        />
        <select
          value={filters.channel}
          onChange={(e) => setFilters((f) => ({ ...f, channel: e.target.value, page: 1 }))}
          className="rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--color-border-strong)' }}
        >
          <option value="">{t('billing.allChannels')}</option>
          <option value="POS">{t('billing.offlineChannel')}</option>
          <option value="ONLINE">{t('billing.onlineChannel')}</option>
        </select>
        <select
          value={filters.paymentMethod}
          onChange={(e) => setFilters((f) => ({ ...f, paymentMethod: e.target.value, page: 1 }))}
          className="rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--color-border-strong)' }}
        >
          <option value="">All Payment Methods</option>
          {['CASH', 'UPI', 'CARD', 'CREDIT', 'COD', 'PAY_AT_STORE'].map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <input
          type="date"
          value={filters.startDate}
          onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
          className="rounded-md border px-2.5 py-1.5 text-xs"
          style={{ borderColor: 'var(--color-border-strong)' }}
        />
        <input
          type="date"
          value={filters.endDate}
          onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
          className="rounded-md border px-2.5 py-1.5 text-xs"
          style={{ borderColor: 'var(--color-border-strong)' }}
        />
      </div>

      <DataTable
        columns={columns}
        rows={sales}
        loading={loading}
        meta={meta}
        onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
      />

      {/* Detail Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={`Invoice ${detail?.invoiceNumber || ''}`}
        subtitle={detail ? `${formatDateTimeIN(detail.createdAt)} · Cashier: ${detail.cashier?.fullName}` : ''}
        size="lg"
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="border rounded-md overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
              <table className="w-full text-left">
                <thead className="border-b" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                  <tr>
                    <th className="p-2">Product</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Rate</th>
                    <th className="p-2 text-right">GST</th>
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                  {detail.items.map((it) => (
                    <tr key={it.id}>
                      <td className="p-2">{productName(it.product)}</td>
                      <td className="p-2 text-right font-mono-num">{Number(it.quantity)}</td>
                      <td className="p-2 text-right font-mono-num">{formatINR(it.unitPrice)}</td>
                      <td className="p-2 text-right font-mono-num">{Number(it.taxRate)}% ({formatINR(it.taxAmount)})</td>
                      <td className="p-2 text-right font-mono-num">{formatINR(it.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-between items-center pt-2">
              <div className="flex flex-wrap gap-2">
                {detail.status !== 'CANCELLED' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const sid = detail.id;
                      setDetail(null);
                      navigate(`/picking/${sid}`);
                    }}
                  >
                    <Mic className="h-3.5 w-3.5" /> SMS Voice Picking
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</Button>
                <Button size="sm" onClick={() => downloadPdf(detail)}><FileDown className="h-3.5 w-3.5" /> PDF</Button>
              </div>
              <div className="text-right font-mono-num text-sm font-bold">Total: {formatINR(detail.totalAmount)}</div>
            </div>
          </div>
        )}
      </Modal>

      {/* Return Modal */}
      <Modal open={Boolean(returnTarget)} onClose={() => setReturnTarget(null)} title={`Return Items — ${returnTarget?.invoiceNumber || ''}`} size="md">
        <form onSubmit={handleReturnSubmit} className="space-y-3 text-sm">
          <div className="space-y-2">
            {returnForm.items.map((it, idx) => (
              <div key={it.saleItemId} className="border rounded p-2.5 flex items-center justify-between gap-2 text-xs" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex-1">
                  <div className="font-medium">{it.name}</div>
                  <div style={{ color: 'var(--color-ink-muted)' }}>Bought: {it.maxQty}</div>
                </div>
                <input
                  type="number"
                  min="0"
                  max={it.maxQty}
                  step="0.1"
                  value={it.quantity}
                  onChange={(e) =>
                    setReturnForm((f) => ({
                      ...f,
                      items: f.items.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row)),
                    }))
                  }
                  className="w-16 rounded border px-2 py-1 font-mono-num"
                  style={{ borderColor: 'var(--color-border-strong)' }}
                />
                <label className="inline-flex items-center gap-1 whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={it.restockable}
                    onChange={(e) =>
                      setReturnForm((f) => ({
                        ...f,
                        items: f.items.map((row, i) => (i === idx ? { ...row, restockable: e.target.checked } : row)),
                      }))
                    }
                  />
                  Restock
                </label>
              </div>
            ))}
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Refund Mode</label>
            <select
              value={returnForm.refundMethod}
              onChange={(e) => setReturnForm((f) => ({ ...f, refundMethod: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="CASH">Cash Refund</option>
              <option value="UPI">UPI Refund</option>
              <option value="CREDIT_NOTE">Adjust Customer Credit Ledger</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reason *</label>
            <input required value={returnForm.reason} onChange={(e) => setReturnForm((f) => ({ ...f, reason: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReturnTarget(null)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Process Refund</Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Sale Modal */}
      <Modal open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title={`Cancel Invoice ${cancelTarget?.invoiceNumber || ''}`} size="sm">
        <form onSubmit={handleCancelSubmit} className="space-y-3 text-sm">
          <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            Cancelling restores all sold items back to inventory and reverses credit ledger entries.
          </p>
          <div>
            <label className="block text-xs font-medium mb-1">Cancellation Reason *</label>
            <input required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>Keep Sale</Button>
            <Button type="submit" variant="danger" loading={submitting}>Confirm Cancellation</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
