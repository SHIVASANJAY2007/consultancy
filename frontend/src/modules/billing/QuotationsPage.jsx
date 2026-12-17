import { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Plus,
  FileDown,
  CheckCircle2,
  ArrowRightCircle,
  Search,
  Trash2,
  Printer,
  PackageCheck,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateIN, formatDateTimeIN } from '../../utils/formatters';
import { downloadBlobFromApi, downloadSaleInvoicePdf } from '../../utils/exportUtils';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { ThermalReceipt } from '../../components/ui/ThermalReceipt';

const STATUS_TONE = {
  DRAFT: 'neutral',
  SENT: 'info',
  ACCEPTED: 'warning',
  CONVERTED: 'success',
  REJECTED: 'danger',
  EXPIRED: 'danger',
};

const defaultValidUntil = () => {
  const d = new Date();
  d.setDate(d.getDate() + 15);
  return d.toISOString().slice(0, 10);
};

export function QuotationsPage() {
  const toast = useToast();
  const { productName } = useLanguage();

  const [quotations, setQuotations] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // New Bulk Quotation Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [validUntil, setValidUntil] = useState(defaultValidUntil);
  const [freightCharges, setFreightCharges] = useState('0');
  const [billDiscount, setBillDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [quoteItems, setQuoteItems] = useState([]);
  const [saving, setSaving] = useState(false);

  // Quick Add Product picker inside modal
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('10');
  const [pickRate, setPickRate] = useState('');
  const [pickDiscPct, setPickDiscPct] = useState('5');

  // Convert to Bill modal & Receipt modal
  const [convertTarget, setConvertTarget] = useState(null);
  const [convertPayMethod, setConvertPayMethod] = useState('CASH');
  const [converting, setConverting] = useState(false);
  const [convertedSale, setConvertedSale] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [qRes, pRes, cRes, sRes] = await Promise.all([
        api.get('/quotations'),
        api.get('/products?limit=250&isActive=true'),
        api.get('/customers?limit=250'),
        api.get('/settings'),
      ]);
      setQuotations(qRes.data.data || []);
      setProducts(pRes.data.data || []);
      setCustomers(cRes.data.data || []);
      setSettings(sRes.data.data || null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load quotations'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredQuotations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quotations.filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false;
      if (!q) return true;
      return (
        row.quotationNumber.toLowerCase().includes(q) ||
        (row.customer?.fullName || 'walk-in').toLowerCase().includes(q)
      );
    });
  }, [quotations, search, statusFilter]);

  const kpis = useMemo(() => {
    const total = quotations.length;
    const open = quotations.filter((q) => ['SENT', 'ACCEPTED', 'DRAFT'].includes(q.status)).length;
    const converted = quotations.filter((q) => q.status === 'CONVERTED').length;
    const totalValue = quotations.reduce((s, q) => s + Number(q.totalAmount || 0), 0);
    return { total, open, converted, totalValue };
  }, [quotations]);

  const selectedPickProduct = useMemo(
    () => products.find((p) => String(p.id) === String(pickProductId)) || null,
    [products, pickProductId]
  );

  useEffect(() => {
    if (selectedPickProduct) {
      setPickRate(String(Number(selectedPickProduct.sellingPrice || 0).toFixed(2)));
    }
  }, [selectedPickProduct]);

  const handleAddLine = () => {
    if (!selectedPickProduct) {
      toast.error('Select a grocery item first.');
      return;
    }
    const qty = Number(pickQty);
    const rate = Number(pickRate || selectedPickProduct.sellingPrice);
    const discPct = Math.min(100, Math.max(0, Number(pickDiscPct || 0)));
    if (!(qty > 0) || !(rate > 0)) {
      toast.error('Enter valid quantity and bulk rate.');
      return;
    }
    setQuoteItems((prev) => {
      const idx = prev.findIndex((x) => x.productId === selectedPickProduct.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: next[idx].quantity + qty,
          unitPrice: rate,
          discountPct: discPct,
        };
        return next;
      }
      return [
        ...prev,
        {
          productId: selectedPickProduct.id,
          product: selectedPickProduct,
          quantity: qty,
          unitPrice: rate,
          discountPct: discPct,
          taxRate: Number(selectedPickProduct.taxRate || 0),
        },
      ];
    });
    setPickProductId('');
    setPickQty('10');
    setPickRate('');
  };

  const draftSummary = useMemo(() => {
    let subtotal = 0;
    let taxAmount = 0;
    let totalQty = 0;
    quoteItems.forEach((it) => {
      const gross = it.quantity * it.unitPrice;
      const afterDisc = gross * (1 - (it.discountPct || 0) / 100);
      const tax = (afterDisc * (it.taxRate || 0)) / 100;
      subtotal += afterDisc;
      taxAmount += tax;
      totalQty += Number(it.quantity || 0);
    });
    const extraDisc = Math.min(subtotal, Math.max(0, Number(billDiscount || 0)));
    const freight = Math.max(0, Number(freightCharges || 0));
    const total = Math.max(0, subtotal - extraDisc + taxAmount + freight);
    return {
      totalQty,
      subtotal: Number(subtotal.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      extraDisc: Number(extraDisc.toFixed(2)),
      freight: Number(freight.toFixed(2)),
      total: Number(total.toFixed(2)),
    };
  }, [quoteItems, billDiscount, freightCharges]);

  const handleSaveQuotation = async (e) => {
    e.preventDefault();
    if (!quoteItems.length) {
      toast.error('Add at least one bulk item to the quotation.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/quotations', {
        customerId: customerId ? Number(customerId) : null,
        validUntil,
        discountAmount: draftSummary.extraDisc,
        freightCharges: draftSummary.freight,
        notes,
        status: 'SENT',
        items: quoteItems.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discountPct: it.discountPct,
          taxRate: it.taxRate,
        })),
      });
      toast.success('Bulk quotation created');
      setCreateOpen(false);
      setQuoteItems([]);
      setCustomerId('');
      setNotes('');
      setBillDiscount('0');
      setFreightCharges('0');
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to create quotation'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (q, nextStatus) => {
    try {
      await api.patch(`/quotations/${q.id}/status`, { status: nextStatus });
      toast.success(`${q.quotationNumber} marked ${nextStatus}`);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleConvertToBill = async () => {
    if (!convertTarget) return;
    setConverting(true);
    try {
      const res = await api.post(`/quotations/${convertTarget.id}/convert`, {
        paymentMethod: convertPayMethod,
      });
      const { sale } = res.data.data;
      toast.success(`Converted ${convertTarget.quotationNumber} to Invoice ${sale.invoiceNumber}`);
      setConvertTarget(null);
      setConvertedSale(sale);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to convert quotation to bill'));
    } finally {
      setConverting(false);
    }
  };

  const columns = [
    {
      key: 'quotationNumber',
      label: 'Quotation',
      render: (r) => (
        <div>
          <div className="font-mono-num font-bold">{r.quotationNumber}</div>
          <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {formatDateIN(r.createdAt)}
          </div>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer / Buyer',
      render: (r) => (
        <div>
          <div className="font-medium">{r.customer?.fullName || 'Walk-in / Bulk Buyer'}</div>
          {r.customer?.phone && (
            <div className="text-[11px] font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
              {r.customer.phone}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'items',
      label: 'Bulk Items & Qty',
      render: (r) => {
        const totalQty = (r.items || []).reduce((s, it) => s + Number(it.quantity || 0), 0);
        return (
          <div className="text-xs">
            <span className="font-semibold">{r.items?.length || 0} SKUs</span>
            <span className="font-mono-num ml-1.5" style={{ color: 'var(--color-ink-muted)' }}>
              ({totalQty} units)
            </span>
          </div>
        );
      },
    },
    { key: 'validUntil', label: 'Valid Until', mono: true, render: (r) => formatDateIN(r.validUntil) },
    { key: 'totalAmount', label: 'Quote Total', align: 'right', mono: true, render: (r) => <strong>{formatINR(r.totalAmount)}</strong> },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={STATUS_TONE[r.status] || 'neutral'}>{r.status}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => downloadBlobFromApi(`/quotations/${r.id}/pdf`, `Quotation-${r.quotationNumber}.pdf`)}
            title="Download Quotation PDF"
          >
            <FileDown className="h-3.5 w-3.5" />
          </Button>
          {r.status === 'SENT' && (
            <Button size="sm" variant="secondary" onClick={() => handleStatusChange(r, 'ACCEPTED')}>
              Accept
            </Button>
          )}
          {r.status !== 'CONVERTED' && r.status !== 'REJECTED' && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setConvertPayMethod('CASH');
                setConvertTarget(r);
              }}
            >
              <ArrowRightCircle className="h-3.5 w-3.5" /> Bill
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: 'Billing Manager' }, { label: 'Quotations' }]}
        title="Bulk & Wholesale Quotations"
        subtitle="Create large-quantity grocery quotations with bulk rates, download quote PDFs, and convert accepted quotes directly into GST bills."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setValidUntil(defaultValidUntil());
              setCreateOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" /> New Bulk Quotation
          </Button>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Total Quotations
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">{kpis.total}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Open / Accepted
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">{kpis.open}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Converted to Bills
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">{kpis.converted}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Total Quoted Value
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">{formatINR(kpis.totalValue)}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="erp-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--color-ink-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search quote no or customer..."
            className="w-full rounded-lg border pl-9 pr-3 py-1.5 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {['', 'SENT', 'ACCEPTED', 'CONVERTED', 'REJECTED'].map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className="px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: statusFilter === st ? 'var(--color-active-bg)' : 'var(--color-surface)',
                color: statusFilter === st ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                borderColor: 'var(--color-border)',
              }}
            >
              {st || 'All'}
            </button>
          ))}
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={filteredQuotations}
        loading={loading}
        emptyTitle="No bulk quotations yet"
        emptyDescription="Create a wholesale or large-quantity quotation for customers."
      />

      {/* New Bulk Quotation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Bulk / Large-Quantity Quotation"
        size="xl"
      >
        <form onSubmit={handleSaveQuotation} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">Customer / Bulk Buyer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full rounded-md border px-2.5 py-1.5"
              >
                <option value="">Walk-in / Bulk Buyer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Valid Until *</label>
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full rounded-md border px-2.5 py-1.5 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Notes / Event Reference</label>
              <input
                type="text"
                placeholder="E.g. Catering / Marriage / Hostel monthly"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-md border px-2.5 py-1.5"
              />
            </div>
          </div>

          {/* Add Large Quantity Item Bar */}
          <div
            className="rounded-lg border p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
            style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
          >
            <div className="sm:col-span-5">
              <label className="block font-semibold mb-1">Select Grocery Item</label>
              <select
                value={pickProductId}
                onChange={(e) => setPickProductId(e.target.value)}
                className="w-full rounded border px-2 py-1.5"
              >
                <option value="">Choose item...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {productName(p)} (Stock: {p.availableStock} {p.unit?.shortCode} · ₹{p.sellingPrice})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Bulk Qty</label>
              <input
                type="number"
                min="1"
                step="0.5"
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
                className="w-full rounded border px-2 py-1.5 font-mono-num text-right"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1">Bulk Rate (₹)</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={pickRate}
                onChange={(e) => setPickRate(e.target.value)}
                className="w-full rounded border px-2 py-1.5 font-mono-num text-right"
              />
            </div>
            <div className="sm:col-span-1">
              <label className="block font-semibold mb-1">Disc %</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={pickDiscPct}
                onChange={(e) => setPickDiscPct(e.target.value)}
                className="w-full rounded border px-2 py-1.5 font-mono-num text-right"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="button" size="sm" className="w-full" onClick={handleAddLine}>
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>
          </div>

          {/* Quoted Items Table */}
          <div className="border rounded-lg overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
            <table className="w-full text-left border-collapse">
              <thead style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
                <tr className="border-b" style={{ borderColor: 'var(--color-border)' }}>
                  <th className="py-1.5 px-2.5">S.No</th>
                  <th className="py-1.5 px-2.5">Item</th>
                  <th className="py-1.5 px-2.5 text-right">Bulk Qty</th>
                  <th className="py-1.5 px-2.5 text-right">Rate</th>
                  <th className="py-1.5 px-2.5 text-right">Disc %</th>
                  <th className="py-1.5 px-2.5 text-right">GST %</th>
                  <th className="py-1.5 px-2.5 text-right">Amount</th>
                  <th className="py-1.5 px-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                {quoteItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center" style={{ color: 'var(--color-ink-muted)' }}>
                      Add large-quantity grocery items above to build this quotation.
                    </td>
                  </tr>
                ) : (
                  quoteItems.map((it, idx) => {
                    const net = it.quantity * it.unitPrice * (1 - (it.discountPct || 0) / 100);
                    const total = net * (1 + (it.taxRate || 0) / 100);
                    return (
                      <tr key={it.productId}>
                        <td className="py-1.5 px-2.5 font-mono-num">{idx + 1}</td>
                        <td className="py-1.5 px-2.5">
                          <div className="font-semibold">{productName(it.product)}</div>
                          <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                            Current Stock: {it.product.availableStock} {it.product.unit?.shortCode}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">{it.quantity}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-num">{formatINR(it.unitPrice)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-num">{it.discountPct}%</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-num">{it.taxRate}%</td>
                        <td className="py-1.5 px-2.5 text-right font-mono-num font-bold">{formatINR(total)}</td>
                        <td className="py-1.5 px-2 text-right">
                          <button
                            type="button"
                            onClick={() => setQuoteItems((prev) => prev.filter((x) => x.productId !== it.productId))}
                            className="p-1 rounded hover:bg-[var(--color-danger-soft)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--color-danger)' }} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block font-semibold mb-1">Extra Bulk Discount (₹)</label>
              <input
                type="number"
                min="0"
                value={billDiscount}
                onChange={(e) => setBillDiscount(e.target.value)}
                className="w-full rounded border px-2.5 py-1.5 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Transport / Freight (₹)</label>
              <input
                type="number"
                min="0"
                value={freightCharges}
                onChange={(e) => setFreightCharges(e.target.value)}
                className="w-full rounded border px-2.5 py-1.5 font-mono-num"
              />
            </div>
            <div
              className="rounded-lg border p-2.5 flex items-center justify-between font-bold"
              style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}
            >
              <span>Total ({draftSummary.totalQty} units)</span>
              <span className="font-mono-num text-sm">{formatINR(draftSummary.total)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Quotation</Button>
          </div>
        </form>
      </Modal>

      {/* Convert to Bill Modal */}
      <Modal
        open={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title={`Convert ${convertTarget?.quotationNumber || ''} to Final Bill`}
        size="sm"
      >
        {convertTarget && (
          <div className="space-y-4 text-xs">
            <p style={{ color: 'var(--color-ink-muted)' }}>
              Converting this quotation will deduct FEFO shelf stock for all bulk items and generate a GST invoice for{' '}
              <strong style={{ color: 'var(--color-ink)' }}>{formatINR(convertTarget.totalAmount)}</strong>.
            </p>
            <div>
              <label className="block font-semibold mb-1">Payment Mode</label>
              <select
                value={convertPayMethod}
                onChange={(e) => setConvertPayMethod(e.target.value)}
                className="w-full rounded border px-2.5 py-2"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI / Bank Transfer</option>
                <option value="CARD">Card</option>
                <option value="CREDIT">Credit Account</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConvertTarget(null)}>Cancel</Button>
              <Button loading={converting} onClick={handleConvertToBill}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm &amp; Generate Bill
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Converted Invoice Thermal Receipt Modal */}
      <Modal
        open={Boolean(convertedSale)}
        onClose={() => setConvertedSale(null)}
        title={`Invoice ${convertedSale?.invoiceNumber || ''}`}
        subtitle={convertedSale ? `Saved on ${formatDateTimeIN(convertedSale.createdAt)}` : ''}
        size="md"
      >
        {convertedSale && (
          <div className="space-y-4">
            <ThermalReceipt sale={convertedSale} settings={settings} />
            <div className="no-print flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConvertedSale(null)}>
                <PackageCheck className="h-4 w-4" /> Close
              </Button>
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Receipt
              </Button>
              <Button onClick={() => downloadSaleInvoicePdf(convertedSale.id, convertedSale.invoiceNumber)}>
                <FileDown className="h-4 w-4" /> Download PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
