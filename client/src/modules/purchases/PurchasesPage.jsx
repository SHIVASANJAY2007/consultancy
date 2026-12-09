import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Check, PackageCheck, FileDown, XCircle, Kanban } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatINR, formatDateIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

const STATUS_TONE = {
  DRAFT: 'neutral',
  APPROVED: 'info',
  PARTIAL: 'warning',
  RECEIVED: 'success',
  CANCELLED: 'danger',
};

const TRACKING_LABEL = {
  TO_ORDER: { label: 'To Order', tone: 'neutral' },
  DELIVERY_IN_PROGRESS: { label: 'Delivery in Progress', tone: 'warning' },
  RECEIVED: { label: 'Received', tone: 'info' },
  VERIFIED: { label: 'Verified', tone: 'success' },
};

export function PurchasesPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [poForm, setPoForm] = useState({
    supplierId: '',
    expectedDate: '',
    notes: '',
    items: [{ productId: '', orderedQty: 10, unitCost: 0, taxRate: 5 }],
  });

  const [receiveTarget, setReceiveTarget] = useState(null);
  const [receiveForm, setReceiveForm] = useState({ supplierInvoiceNo: '', notes: '', items: [] });
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [poRes, supRes, prodRes] = await Promise.all([
        api.get('/purchases?limit=50'),
        api.get('/suppliers?activeOnly=true'),
        api.get('/products?limit=200&isActive=true'),
      ]);
      setOrders(poRes.data.data || []);
      setSuppliers(supRes.data.data || []);
      setProducts(prodRes.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreatePo = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/purchases', {
        supplierId: Number(poForm.supplierId),
        expectedDate: poForm.expectedDate || null,
        notes: poForm.notes || null,
        items: poForm.items.map((it) => ({
          productId: Number(it.productId),
          orderedQty: Number(it.orderedQty),
          unitCost: Number(it.unitCost),
          taxRate: Number(it.taxRate),
        })),
      });
      toast.success('Purchase Order created (Draft). Approve before receiving goods.');
      setCreateOpen(false);
      setSearchParams({});
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id) => {
    try {
      await api.post(`/purchases/${id}/approve`);
      toast.success('Purchase Order approved');
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleCancel = async (id) => {
    try {
      await api.post(`/purchases/${id}/cancel`);
      toast.success('Purchase Order cancelled');
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const openReceiveModal = (po) => {
    setReceiveTarget(po);
    setReceiveForm({
      supplierInvoiceNo: '',
      notes: '',
      items: po.items
        .filter((it) => Number(it.orderedQty) - Number(it.receivedQty) > 0)
        .map((it) => ({
          poItemId: it.id,
          productName: it.product?.name,
          remaining: Number(it.orderedQty) - Number(it.receivedQty),
          quantityReceived: Number(it.orderedQty) - Number(it.receivedQty),
          unitCost: Number(it.unitCost),
          batchNumber: `B-${it.product?.sku?.slice(-4) || 'NEW'}-${Date.now().toString().slice(-4)}`,
          expiryDate: '',
          location: 'MAIN_STORE',
        })),
    });
  };

  const handleReceiveGoods = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post(`/purchases/${receiveTarget.id}/receive`, {
        supplierInvoiceNo: receiveForm.supplierInvoiceNo || null,
        notes: receiveForm.notes || null,
        items: receiveForm.items
          .filter((i) => Number(i.quantityReceived) > 0)
          .map((i) => ({
            poItemId: i.poItemId,
            quantityReceived: Number(i.quantityReceived),
            unitCost: Number(i.unitCost),
            batchNumber: i.batchNumber,
            expiryDate: i.expiryDate || null,
            location: i.location,
          })),
      });
      toast.success('Goods received! Stock batches & supplier payable updated.');
      setReceiveTarget(null);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const downloadPoPdf = async (po) => {
    try {
      const res = await api.get(`/purchases/${po.id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PO-${po.poNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download PO PDF');
    }
  };

  const columns = [
    {
      key: 'poNumber',
      label: 'PO #',
      mono: true,
      render: (r) => (
        <div>
          <div className="font-semibold">{r.poNumber}</div>
          <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{formatDateIN(r.orderDate)}</div>
        </div>
      ),
    },
    { key: 'supplier', label: 'Supplier', render: (r) => r.supplier?.businessName },
    { key: 'items', label: 'Items', align: 'right', render: (r) => `${r.items?.length || 0} lines` },
    { key: 'totalAmount', label: 'Total', align: 'right', mono: true, render: (r) => formatINR(r.totalAmount) },
    {
      key: 'status',
      label: 'Status',
      render: (r) => {
        const tr = TRACKING_LABEL[r.trackingStatus] || null;
        return (
          <div className="flex flex-wrap gap-1">
            <Badge tone={STATUS_TONE[r.status] || 'neutral'}>{r.status}</Badge>
            {tr && r.status !== 'CANCELLED' && <Badge tone={tr.tone}>{tr.label}</Badge>}
          </div>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => downloadPoPdf(r)} title="Download PO PDF">
            <FileDown className="h-3.5 w-3.5" />
          </Button>
          {r.status === 'DRAFT' && hasPermission('purchases.approve') && (
            <Button variant="secondary" size="sm" onClick={() => handleApprove(r.id)}>
              <Check className="h-3.5 w-3.5" /> Approve
            </Button>
          )}
          {['APPROVED', 'PARTIAL'].includes(r.status) && hasPermission('purchases.write') && (
            <Button size="sm" onClick={() => openReceiveModal(r)}>
              <PackageCheck className="h-3.5 w-3.5" /> Receive
            </Button>
          )}
          {r.status === 'DRAFT' && hasPermission('purchases.approve') && (
            <Button variant="ghost" size="sm" onClick={() => handleCancel(r.id)} title="Cancel PO">
              <XCircle className="h-3.5 w-3.5" style={{ color: 'var(--color-danger)' }} />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: 'Supply Chain' }, { label: 'Purchases' }]}
        title="Purchase Orders & Goods Receipts"
        subtitle="Create POs, approve orders, receive full or partial deliveries into batches, and generate PO PDFs."
        actions={
          <>
            <Link to="/suppliers?tab=board">
              <Button variant="secondary" size="sm">
                <Kanban className="h-3.5 w-3.5" /> Order Tracking Board
              </Button>
            </Link>
            {hasPermission('purchases.write') && (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Purchase Order
              </Button>
            )}
          </>
        }
      />

      <DataTable columns={columns} rows={orders} loading={loading} />

      {/* Create PO Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Purchase Order" size="lg">
        <form onSubmit={handleCreatePo} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Supplier *</label>
              <select
                required
                value={poForm.supplierId}
                onChange={(e) => setPoForm((f) => ({ ...f, supplierId: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="">Select supplier</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.businessName}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Expected Delivery Date</label>
              <input
                type="date"
                value={poForm.expectedDate}
                onChange={(e) => setPoForm((f) => ({ ...f, expectedDate: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Order Line Items</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  setPoForm((f) => ({
                    ...f,
                    items: [...f.items, { productId: '', orderedQty: 10, unitCost: 0, taxRate: 5 }],
                  }))
                }
              >
                + Add Line
              </Button>
            </div>
            {poForm.items.map((line, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end border p-2.5 rounded-md" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-12 sm:col-span-5">
                  <label className="block text-[11px] mb-1">Product</label>
                  <select
                    required
                    value={line.productId}
                    onChange={(e) => {
                      const prod = products.find((p) => String(p.id) === e.target.value);
                      setPoForm((f) => ({
                        ...f,
                        items: f.items.map((it, i) =>
                          i === idx
                            ? { ...it, productId: e.target.value, unitCost: prod?.purchasePrice || 0, taxRate: prod?.taxRate || 0 }
                            : it
                        ),
                      }));
                    }}
                    className="w-full rounded border px-2 py-1.5 text-xs"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  >
                    <option value="">Select product</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
                  </select>
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[11px] mb-1">Qty</label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={line.orderedQty}
                    onChange={(e) =>
                      setPoForm((f) => ({
                        ...f,
                        items: f.items.map((it, i) => (i === idx ? { ...it, orderedQty: e.target.value } : it)),
                      }))
                    }
                    className="w-full rounded border px-2 py-1.5 text-xs font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
                <div className="col-span-4 sm:col-span-3">
                  <label className="block text-[11px] mb-1">Cost (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={line.unitCost}
                    onChange={(e) =>
                      setPoForm((f) => ({
                        ...f,
                        items: f.items.map((it, i) => (i === idx ? { ...it, unitCost: e.target.value } : it)),
                      }))
                    }
                    className="w-full rounded border px-2 py-1.5 text-xs font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[11px] mb-1">GST %</label>
                  <input
                    type="number"
                    min="0"
                    max="28"
                    value={line.taxRate}
                    onChange={(e) =>
                      setPoForm((f) => ({
                        ...f,
                        items: f.items.map((it, i) => (i === idx ? { ...it, taxRate: e.target.value } : it)),
                      }))
                    }
                    className="w-full rounded border px-2 py-1.5 text-xs font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create Draft PO</Button>
          </div>
        </form>
      </Modal>

      {/* Receive Goods Modal */}
      <Modal
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title={`Receive Goods — ${receiveTarget?.poNumber || ''}`}
        subtitle="Stock batches and supplier payables update atomically upon receipt."
        size="lg"
      >
        <form onSubmit={handleReceiveGoods} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Supplier Invoice No.</label>
              <input
                value={receiveForm.supplierInvoiceNo}
                onChange={(e) => setReceiveForm((f) => ({ ...f, supplierInvoiceNo: e.target.value }))}
                placeholder="e.g. INV-2026-881"
                className="w-full rounded-md border px-3 py-2 font-mono-num"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Receiving Notes</label>
              <input
                value={receiveForm.notes}
                onChange={(e) => setReceiveForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full rounded-md border px-3 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {receiveForm.items.map((item, idx) => (
              <div key={item.poItemId} className="border rounded-md p-3 space-y-2" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex justify-between text-xs font-semibold">
                  <span>{item.productName}</span>
                  <span style={{ color: 'var(--color-ink-muted)' }}>Pending: {item.remaining}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] mb-0.5">Receive Qty</label>
                    <input
                      type="number"
                      min="0"
                      max={item.remaining}
                      step="0.1"
                      value={item.quantityReceived}
                      onChange={(e) =>
                        setReceiveForm((f) => ({
                          ...f,
                          items: f.items.map((it, i) => (i === idx ? { ...it, quantityReceived: e.target.value } : it)),
                        }))
                      }
                      className="w-full rounded border px-2 py-1 text-xs font-mono-num"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] mb-0.5">Batch #</label>
                    <input
                      value={item.batchNumber}
                      onChange={(e) =>
                        setReceiveForm((f) => ({
                          ...f,
                          items: f.items.map((it, i) => (i === idx ? { ...it, batchNumber: e.target.value } : it)),
                        }))
                      }
                      className="w-full rounded border px-2 py-1 text-xs font-mono-num"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] mb-0.5">Expiry Date</label>
                    <input
                      type="date"
                      value={item.expiryDate}
                      onChange={(e) =>
                        setReceiveForm((f) => ({
                          ...f,
                          items: f.items.map((it, i) => (i === idx ? { ...it, expiryDate: e.target.value } : it)),
                        }))
                      }
                      className="w-full rounded border px-2 py-1 text-xs"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] mb-0.5">Location</label>
                    <select
                      value={item.location}
                      onChange={(e) =>
                        setReceiveForm((f) => ({
                          ...f,
                          items: f.items.map((it, i) => (i === idx ? { ...it, location: e.target.value } : it)),
                        }))
                      }
                      className="w-full rounded border px-2 py-1 text-xs"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    >
                      <option value="MAIN_STORE">Main Store</option>
                      <option value="GODOWN">Godown</option>
                      <option value="COLD_STORAGE">Cold Storage</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setReceiveTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving}>Post Goods Receipt</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
