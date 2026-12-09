import { useEffect, useState } from 'react';
import { Truck, CheckCircle2, XCircle, Eye, FileDown, Printer, ReceiptText } from 'lucide-react';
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

const ORDER_TONE = {
  PENDING: 'warning',
  CONFIRMED: 'info',
  PREPARING: 'info',
  READY_FOR_PICKUP: 'accent',
  OUT_FOR_DELIVERY: 'accent',
  DELIVERED: 'success',
  CANCELLED: 'danger',
};

export function OnlineOrdersPage({ embedded = false }) {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { t, productName, unitCode } = useLanguage();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  const [selected, setSelected] = useState(null);
  const [deliveryForm, setDeliveryForm] = useState({ deliveryPersonName: '', deliveryPersonPhone: '' });
  const [updating, setUpdating] = useState(false);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/online-orders?status=${statusFilter}&limit=50`);
      setOrders(res.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [statusFilter]);

  const changeStatus = async (orderId, status, extra = {}) => {
    setUpdating(true);
    try {
      const res = await api.patch(`/online-orders/${orderId}/status`, { status, ...extra });
      toast.success(`Order updated to ${status}`);
      setSelected(res.data.data);
      loadOrders();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdating(false);
    }
  };

  const downloadInvoicePdf = async (sale) => {
    if (!sale?.id) return;
    try {
      const res = await api.get(`/pos/sales/${sale.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice-${sale.invoiceNumber || sale.id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download invoice PDF');
    }
  };

  const columns = [
    {
      key: 'orderNumber',
      label: 'Order #',
      mono: true,
      render: (r) => (
        <div>
          <div className="font-semibold">{r.orderNumber}</div>
          <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{formatDateTimeIN(r.createdAt)}</div>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div>
          <div className="font-medium">{r.customer?.fullName}</div>
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{r.customer?.phone}</div>
        </div>
      ),
    },
    { key: 'fulfillmentType', label: 'Fulfillment', render: (r) => `${r.fulfillmentType} · ${r.paymentMethod}` },
    { key: 'totalAmount', label: 'Total', align: 'right', mono: true, render: (r) => formatINR(r.totalAmount) },
    { key: 'status', label: 'Status', render: (r) => <Badge tone={ORDER_TONE[r.status] || 'neutral'}>{r.status}</Badge> },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex gap-1">
          {r.sale?.id && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => downloadInvoicePdf(r.sale)}
              title={`Download Invoice ${r.sale.invoiceNumber}`}
            >
              <FileDown className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelected(r);
              setDeliveryForm({
                deliveryPersonName: r.deliveryPersonName || '',
                deliveryPersonPhone: r.deliveryPersonPhone || '',
              });
            }}
          >
            <Eye className="h-3.5 w-3.5" /> {r.sale?.id ? 'Bill / View' : 'Manage'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          breadcrumbs={[{ label: t('nav.groups.operations') }, { label: t('nav.onlineOrders') }]}
          title={t('billing.onlineOrdersTitle')}
          subtitle={t('billing.onlineOrdersSub')}
        />
      )}

      <div className="flex flex-wrap gap-1.5">
        {['', 'PENDING', 'CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].map((st) => (
          <button
            key={st || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(st)}
            className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: statusFilter === st ? 'var(--color-accent)' : 'var(--color-surface)',
              color: statusFilter === st ? '#fff' : 'var(--color-ink-muted)',
              borderColor: 'var(--color-border)',
            }}
          >
            {st || 'All Orders'}
          </button>
        ))}
      </div>

      <DataTable columns={columns} rows={orders} loading={loading} />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Order ${selected?.orderNumber || ''}`}
        subtitle={selected ? `${selected.customer?.fullName} · ${selected.fulfillmentType} · ${selected.paymentMethod}` : ''}
        size="lg"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-md" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
              <div>Status: <Badge tone={ORDER_TONE[selected.status]}>{selected.status}</Badge></div>
              <div>Payment: <Badge tone={selected.paymentStatus === 'PAID' ? 'success' : 'warning'}>{selected.paymentStatus}</Badge></div>
              {selected.sale && <div>Linked Invoice: <strong className="font-mono-num">{selected.sale.invoiceNumber}</strong></div>}
            </div>

            {selected.address && (
              <div className="border rounded-md p-3" style={{ borderColor: 'var(--color-border)' }}>
                <div className="font-semibold mb-0.5">Delivery Address</div>
                <div>{selected.address.line1}, {selected.address.city} - {selected.address.pincode}</div>
              </div>
            )}

            <div className="border rounded-md overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
              <table className="w-full text-left">
                <thead className="border-b" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                  <tr>
                    <th className="p-2">Product</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2 text-right">Rate</th>
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                  {selected.items.map((it) => (
                    <tr key={it.id}>
                      <td className="p-2">{productName(it.product)}</td>
                      <td className="p-2 text-right font-mono-num">{Number(it.quantity)} {unitCode(it.product?.unit)}</td>
                      <td className="p-2 text-right font-mono-num">{formatINR(it.unitPrice)}</td>
                      <td className="p-2 text-right font-mono-num">{formatINR(it.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selected.fulfillmentType === 'DELIVERY' && !['DELIVERED', 'CANCELLED'].includes(selected.status) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block mb-1 font-medium">Delivery Person Name</label>
                  <input
                    value={deliveryForm.deliveryPersonName}
                    onChange={(e) => setDeliveryForm((f) => ({ ...f, deliveryPersonName: e.target.value }))}
                    className="w-full rounded border px-2.5 py-1.5"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Delivery Phone</label>
                  <input
                    value={deliveryForm.deliveryPersonPhone}
                    onChange={(e) => setDeliveryForm((f) => ({ ...f, deliveryPersonPhone: e.target.value }))}
                    className="w-full rounded border px-2.5 py-1.5 font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
              </div>
            )}

            {selected.sale && (
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-md border" style={{ backgroundColor: 'var(--color-success-soft)', borderColor: '#CBE7D5' }}>
                <div>
                  Invoice Generated: <strong className="font-mono-num">{selected.sale.invoiceNumber}</strong> (Stock Deducted)
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" /> {t('billing.printBill')}
                  </Button>
                  <Button size="sm" onClick={() => downloadInvoicePdf(selected.sale)}>
                    <FileDown className="h-3.5 w-3.5" /> {t('billing.downloadInvoicePdf')}
                  </Button>
                </div>
              </div>
            )}

            {hasPermission('orders.manage') && !['DELIVERED', 'CANCELLED'].includes(selected.status) && (
              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                {selected.status === 'PENDING' && (
                  <>
                    <Button variant="secondary" size="sm" loading={updating} onClick={() => changeStatus(selected.id, 'CONFIRMED')}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> {t('billing.acceptAndReserve')}
                    </Button>
                    <Button size="sm" loading={updating} onClick={() => changeStatus(selected.id, 'DELIVERED')}>
                      <ReceiptText className="h-3.5 w-3.5" /> {t('billing.generateBillAndDeduct')}
                    </Button>
                  </>
                )}
                {selected.status === 'CONFIRMED' && (
                  <Button size="sm" loading={updating} onClick={() => changeStatus(selected.id, 'PREPARING')}>
                    {t('billing.markPreparing')}
                  </Button>
                )}
                {selected.status === 'PREPARING' && selected.fulfillmentType === 'PICKUP' && (
                  <Button size="sm" loading={updating} onClick={() => changeStatus(selected.id, 'READY_FOR_PICKUP')}>
                    {t('billing.readyPickup')}
                  </Button>
                )}
                {selected.status === 'PREPARING' && selected.fulfillmentType === 'DELIVERY' && (
                  <Button size="sm" loading={updating} onClick={() => changeStatus(selected.id, 'OUT_FOR_DELIVERY', deliveryForm)}>
                    <Truck className="h-3.5 w-3.5" /> {t('billing.dispatchDelivery')}
                  </Button>
                )}
                {['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(selected.status) && (
                  <Button size="sm" loading={updating} onClick={() => changeStatus(selected.id, 'DELIVERED')}>
                    {t('billing.markDeliveredInvoice')}
                  </Button>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  loading={updating}
                  onClick={() => changeStatus(selected.id, 'CANCELLED', { cancellationReason: 'Rejected/Cancelled by store' })}
                >
                  <XCircle className="h-3.5 w-3.5" /> {t('billing.cancelOrder')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
