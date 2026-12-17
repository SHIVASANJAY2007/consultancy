import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Eye,
  Search,
  RotateCcw,
  Save,
  X,
  Printer,
  FileDown,
  Camera,
  CheckCircle2,
  PackageCheck,
  Volume2,
  VolumeX,
  MapPin,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateIN, formatDateTimeIN } from '../../utils/formatters';
import { downloadSaleInvoicePdf } from '../../utils/exportUtils';
import { announceProductLocation, buildRackAnnouncement } from '../../utils/voiceAssistant';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { BarcodeScannerModal } from '../../components/ui/BarcodeScannerModal';
import { ThermalReceipt } from '../../components/ui/ThermalReceipt';

const MIN_VISIBLE_ROWS = 6;

const createEmptyRow = (idx) => ({
  rowKey: `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
  code: '',
  productId: null,
  product: null,
  itemQuery: '',
  uqc: '',
  qty: '',
  price: '',
  discPct: '0',
  taxPct: '0',
});

const buildInitialRows = () => Array.from({ length: MIN_VISIBLE_ROWS }, (_, i) => createEmptyRow(i));

const toDateInputValue = (dt = new Date()) => {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const round2 = (n) => Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export function RetailSalesEntry({ onViewBills }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { productName, lang } = useLanguage();

  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceLang, setVoiceLang] = useState(() => (lang === 'ta' ? 'ta' : 'en'));
  const [lastVoiceText, setLastVoiceText] = useState('');

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  // Header metadata
  const [billDate, setBillDate] = useState(() => toDateInputValue());
  const [dueDate, setDueDate] = useState(() => toDateInputValue());
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [inclusiveOfTax, setInclusiveOfTax] = useState(false);

  // Line item grid
  const [rows, setRows] = useState(buildInitialRows);
  const [focusedRowIdx, setFocusedRowIdx] = useState(0);
  const [activeDropdownIdx, setActiveDropdownIdx] = useState(null);
  const [highlightedSuggestionIdx, setHighlightedSuggestionIdx] = useState(0);
  const cellRefs = useRef({});

  const setCellRef = (rowIdx, field) => (el) => {
    cellRefs.current[`${rowIdx}-${field}`] = el;
  };

  const focusCell = useCallback((rowIdx, field) => {
    setFocusedRowIdx(rowIdx);
    setTimeout(() => {
      const el = cellRefs.current[`${rowIdx}-${field}`];
      if (el) {
        el.focus();
        if (typeof el.select === 'function') el.select();
      }
    }, 20);
  }, []);

  // Lookup modal & barcode scanner
  const [lookupRowIdx, setLookupRowIdx] = useState(null);
  const [lookupQuery, setLookupQuery] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Bottom-left detail tabs
  const [detailTab, setDetailTab] = useState('product'); // product | address | payment | transport | notes
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [paymentRef, setPaymentRef] = useState('');
  const [cashTendered, setCashTendered] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState('COUNTER_PICKUP');
  const [transportAgent, setTransportAgent] = useState('');
  const [notes, setNotes] = useState('');

  // Bottom-right GST & charges
  const [billDiscExtra, setBillDiscExtra] = useState('0');
  const [freightCharges, setFreightCharges] = useState('0');
  const [isIgst, setIsIgst] = useState(false);
  const [autoRoundOff, setAutoRoundOff] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `RSE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  );
  const [completedSale, setCompletedSale] = useState(null);

  const loadMasterData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, custRes, setRes] = await Promise.all([
        api.get('/products?limit=250&isActive=true'),
        api.get('/customers?limit=250'),
        api.get('/settings'),
      ]);
      setProducts(prodRes.data.data || []);
      setCustomers(custRes.data.data || []);
      setSettings(setRes.data.data || null);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load billing master data'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c.id) === String(selectedCustomerId)) || null,
    [customers, selectedCustomerId]
  );

  // Auto-update due date when CREDIT is selected
  useEffect(() => {
    if (paymentMode === 'CREDIT') {
      const due = new Date();
      due.setDate(due.getDate() + 10);
      setDueDate(toDateInputValue(due));
    }
  }, [paymentMode]);

  const computeRowNumbers = useCallback(
    (row) => {
      if (!row.productId) {
        return { gross: 0, discAmt: 0, taxable: 0, taxAmt: 0, value: 0 };
      }
      const qty = Math.max(0, Number(row.qty || 0));
      const price = Math.max(0, Number(row.price || 0));
      const discPct = Math.min(100, Math.max(0, Number(row.discPct || 0)));
      const taxPct = Math.max(0, Number(row.taxPct || 0));

      const gross = round2(qty * price);
      const discAmt = round2((gross * discPct) / 100);
      const afterDisc = round2(gross - discAmt);

      let taxable = afterDisc;
      let taxAmt = 0;
      if (inclusiveOfTax && taxPct > 0) {
        taxable = round2(afterDisc / (1 + taxPct / 100));
        taxAmt = round2(afterDisc - taxable);
      } else {
        taxAmt = round2((taxable * taxPct) / 100);
      }
      const value = round2(taxable + taxAmt);
      return { gross, discAmt, taxable, taxAmt, value };
    },
    [inclusiveOfTax]
  );

  const summary = useMemo(() => {
    let subTotal = 0;
    let lineDiscount = 0;
    let taxableItems = 0;
    let totalTax = 0;
    let totalQty = 0;
    let totalItems = 0;

    rows.forEach((r) => {
      if (!r.productId || Number(r.qty || 0) <= 0) return;
      totalItems += 1;
      totalQty += Number(r.qty || 0);
      const calc = computeRowNumbers(r);
      subTotal = round2(subTotal + calc.gross);
      lineDiscount = round2(lineDiscount + calc.discAmt);
      taxableItems = round2(taxableItems + calc.taxable);
      totalTax = round2(totalTax + calc.taxAmt);
    });

    const extraDisc = Math.min(taxableItems, Math.max(0, round2(billDiscExtra)));
    const totalDiscount = round2(lineDiscount + extraDisc);
    const freight = Math.max(0, round2(freightCharges));
    const taxableValue = round2(Math.max(0, taxableItems - extraDisc + freight));

    const cgst = isIgst ? 0 : round2(totalTax / 2);
    const sgst = isIgst ? 0 : round2(totalTax - cgst);
    const igst = isIgst ? round2(totalTax) : 0;

    const rawNet = round2(taxableValue + totalTax);
    const roundedNet = autoRoundOff ? Math.round(rawNet) : rawNet;
    const roundOff = autoRoundOff ? round2(roundedNet - rawNet) : 0;

    return {
      totalItems,
      totalQty: Math.round(totalQty * 1000) / 1000,
      subTotal,
      lineDiscount,
      extraDisc,
      totalDiscount,
      freight,
      taxableValue,
      totalTax,
      cgst,
      sgst,
      igst,
      roundOff,
      netAmount: round2(roundedNet),
    };
  }, [rows, computeRowNumbers, billDiscExtra, freightCharges, isIgst, autoRoundOff]);

  const assignProductToRow = useCallback(
    (idx, prod) => {
      if (!prod) return;
      if (Number(prod.availableStock || 0) <= 0) {
        toast.error(`${prod.name} is out of stock (available: 0).`);
        return;
      }

      setRows((prev) => {
        const existingIdx = prev.findIndex((r, i) => i !== idx && r.productId === prod.id);
        if (existingIdx !== -1) {
          const next = [...prev];
          const curQty = Number(next[existingIdx].qty || 0);
          const nextQty = curQty + 1;
          if (nextQty > Number(prod.availableStock || 0)) {
            toast.error(`Max available stock for ${prod.name} is ${prod.availableStock}`);
            return prev;
          }
          next[existingIdx] = { ...next[existingIdx], qty: String(nextQty) };
          next[idx] = createEmptyRow(idx);
          return next;
        }

        const next = prev.map((r, i) =>
          i === idx
            ? {
                ...r,
                code: prod.sku || prod.barcode || '',
                productId: prod.id,
                product: prod,
                itemQuery: productName(prod),
                uqc: prod.unit?.shortCode || 'pcs',
                qty: r.qty && Number(r.qty) > 0 ? r.qty : '1',
                price: String(Number(prod.sellingPrice || 0).toFixed(2)),
                discPct: r.discPct || '0',
                taxPct: String(Number(prod.taxRate || 0)),
              }
            : r
        );

        if (idx === next.length - 1) {
          next.push(createEmptyRow(next.length));
        }
        return next;
      });
      setFocusedRowIdx(idx);
      setActiveDropdownIdx(null);
      setHighlightedSuggestionIdx(0);
      focusCell(idx, 'qty');
      if (voiceEnabled) {
        const spoken = announceProductLocation(prod, { lang: voiceLang, productNameFn: productName });
        setLastVoiceText(spoken);
      } else {
        setLastVoiceText(buildRackAnnouncement(prod, { lang: voiceLang, productNameFn: productName }));
      }
    },
    [productName, toast, voiceEnabled, voiceLang, focusCell]
  );

  const focusedRow = rows[focusedRowIdx] || rows[0];
  const focusedProduct = focusedRow?.product || null;

  const handleVoiceLangChange = (nextLang) => {
    setVoiceLang(nextLang);
    if (focusedProduct) {
      if (voiceEnabled) {
        const spoken = announceProductLocation(focusedProduct, { lang: nextLang, productNameFn: productName });
        setLastVoiceText(spoken);
      } else {
        setLastVoiceText(buildRackAnnouncement(focusedProduct, { lang: nextLang, productNameFn: productName }));
      }
    }
  };

  const handleCodeMatch = (idx, codeText) => {
    const q = String(codeText || '').trim().toLowerCase();
    if (!q) {
      focusCell(idx, 'itemName');
      return;
    }
    const match = products.find(
      (p) => (p.sku || '').toLowerCase() === q || (p.barcode || '').toLowerCase() === q
    );
    if (match) {
      assignProductToRow(idx, match);
    } else {
      toast.warning(`No item found for code "${codeText}". Use the search icon to pick from catalog.`);
    }
  };

  const handleBarcodeScanned = async (code) => {
    const q = String(code || '').trim().toLowerCase();
    const localMatch = products.find(
      (p) => (p.barcode || '').toLowerCase() === q || (p.sku || '').toLowerCase() === q
    );
    const targetIdx =
      rows.findIndex((r) => !r.productId) !== -1 ? rows.findIndex((r) => !r.productId) : rows.length - 1;

    if (localMatch) {
      assignProductToRow(targetIdx, localMatch);
      toast.success(`Added ${localMatch.name}`);
      return;
    }
    try {
      const res = await api.get(`/products/lookup/${encodeURIComponent(code)}`);
      assignProductToRow(targetIdx, res.data.data);
      toast.success(`Added ${res.data.data.name}`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Barcode ${code} not found`));
    }
  };

  const updateRowField = (idx, field, val) => {
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        if (field === 'qty' && r.product) {
          const num = Number(val);
          if (num > Number(r.product.availableStock || 0)) {
            toast.error(`Only ${r.product.availableStock} ${r.uqc} available in stock.`);
            return { ...r, qty: String(r.product.availableStock) };
          }
        }
        return { ...r, [field]: val };
      })
    );
  };

  const clearRow = (idx) => {
    setRows((prev) => {
      if (prev.length > MIN_VISIBLE_ROWS) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((r, i) => (i === idx ? createEmptyRow(idx) : r));
    });
  };

  const handleClearBill = () => {
    setRows(buildInitialRows());
    setSelectedCustomerId('');
    setBillDate(toDateInputValue());
    setDueDate(toDateInputValue());
    setInclusiveOfTax(false);
    setPaymentMode('CASH');
    setPaymentRef('');
    setCashTendered('');
    setBillDiscExtra('0');
    setFreightCharges('0');
    setIsIgst(false);
    setAutoRoundOff(true);
    setNotes('');
    setTransportAgent('');
    setFocusedRowIdx(0);
    setIdempotencyKey(`RSE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  };

  const handleSaveBill = async (autoPrint = false) => {
    const validRows = rows.filter((r) => r.productId && Number(r.qty || 0) > 0);
    if (!validRows.length) {
      toast.error('Enter at least one grocery item in the billing grid.');
      return;
    }
    if (paymentMode === 'CREDIT' && !selectedCustomerId) {
      toast.error('Please select a registered Customer Account for Credit billing.');
      setDetailTab('payment');
      return;
    }

    setSubmitting(true);
    try {
      const itemsPayload = validRows.map((r) => {
        const calc = computeRowNumbers(r);
        return {
          productId: r.productId,
          quantity: Number(r.qty),
          unitPrice: Number(r.price),
          taxRate: Number(r.taxPct),
          discountAmount: calc.discAmt,
        };
      });

      const noteParts = [
        notes.trim(),
        fulfillmentType === 'HOME_DELIVERY' ? 'Home Delivery' : '',
        transportAgent.trim() ? `Agent/Vehicle: ${transportAgent.trim()}` : '',
        isIgst ? 'IGST Inter-State' : '',
      ].filter(Boolean);

      const res = await api.post('/pos/checkout', {
        idempotencyKey,
        customerId: selectedCustomerId ? Number(selectedCustomerId) : null,
        discountAmount: summary.extraDisc,
        freightCharges: summary.freight,
        roundOff: summary.roundOff,
        inclusiveOfTax,
        billDate,
        creditDueDate: paymentMode === 'CREDIT' ? dueDate : null,
        notes: noteParts.join(' | ') || null,
        items: itemsPayload,
        payments: [
          {
            method: paymentMode,
            amount: summary.netAmount,
            reference: paymentRef.trim() || null,
          },
        ],
      });

      const savedSale = res.data.data;
      setCompletedSale(savedSale);
      toast.success(`Bill ${savedSale.invoiceNumber} saved! Stock & Daily Sales updated.`);
      handleClearBill();
      loadMasterData();
      if (autoPrint) {
        setTimeout(() => window.print(), 250);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save retail bill'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (sale) => {
    if (!sale) return;
    try {
      await downloadSaleInvoicePdf(sale.id, sale.invoiceNumber);
    } catch {
      toast.error('Failed to download invoice PDF');
    }
  };

  const lookupFiltered = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    return products
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          productName(p).toLowerCase().includes(q) ||
          (p.sku || '').toLowerCase().includes(q) ||
          (p.barcode || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [products, lookupQuery, productName]);

  const cashChangeDue = useMemo(() => {
    const tendered = Number(cashTendered || 0);
    if (!cashTendered || tendered <= summary.netAmount) return 0;
    return round2(tendered - summary.netAmount);
  }, [cashTendered, summary.netAmount]);

  const billPrefix = settings?.invoicePrefix || 'SMS';
  const nextBillSeq = String(settings?.nextInvoiceNumber || 1001).padStart(5, '0');
  const displayRackPosition = focusedProduct?.position || focusedProduct?.rack || '—';

  return (
    <div className="space-y-2.5 w-full min-w-0">
      {/* Top Bar: Retail Sales Entry + Voice + New / Scan / View */}
      <div
        className="erp-card px-3.5 py-2 flex flex-wrap items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--color-surface)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="h-7 w-7 rounded-lg flex items-center justify-center font-bold text-[11px] shrink-0"
            style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-surface)' }}
          >
            GST
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold leading-tight truncate">Retail Sales Entry — Grocery Billing</h2>
            <p className="text-[11px] truncate" style={{ color: 'var(--color-ink-muted)' }}>
              GST invoice entry with live FEFO stock deduction &amp; CGST / SGST / IGST breakdown
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          {/* Voice Assistant Controls (EN / தமிழ்) */}
          <div
            className="inline-flex items-center rounded-lg border p-0.5 gap-0.5"
            style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: voiceEnabled ? 'var(--color-active-bg)' : 'transparent',
                color: voiceEnabled ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              }}
              title="Toggle Voice Assistant for Rack Location"
            >
              {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{voiceEnabled ? 'Voice ON' : 'Voice OFF'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleVoiceLangChange('en')}
              className="px-1.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: voiceLang === 'en' ? 'var(--color-accent)' : 'transparent',
                color: voiceLang === 'en' ? 'var(--color-accent-ink)' : 'var(--color-ink-muted)',
              }}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => handleVoiceLangChange('ta')}
              className="px-1.5 py-1 rounded text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: voiceLang === 'ta' ? 'var(--color-accent)' : 'transparent',
                color: voiceLang === 'ta' ? 'var(--color-accent-ink)' : 'var(--color-ink-muted)',
              }}
            >
              தமிழ்
            </button>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={() => setScannerOpen(true)}
            title="Scan product barcode"
          >
            <Camera className="h-3.5 w-3.5" />
            Scan
          </Button>
          <Button size="sm" variant="primary" onClick={handleClearBill}>
            <Plus className="h-3.5 w-3.5" />
            New
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => (onViewBills ? onViewBills() : navigate('/billing?tab=invoices'))}
          >
            <Eye className="h-3.5 w-3.5" />
            View
          </Button>
        </div>
      </div>

      {/* Live Rack & Voice Assistant Guidance Bar */}
      {lastVoiceText && (
        <div
          className="erp-card px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: 'var(--color-accent-soft)',
            borderColor: 'var(--color-accent)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Volume2 className="h-4 w-4 shrink-0" style={{ color: 'var(--color-accent-text)' }} />
            <span className="font-medium truncate">{lastVoiceText}</span>
          </div>
          {focusedProduct && (
            <button
              type="button"
              onClick={() => {
                const spoken = announceProductLocation(focusedProduct, { lang: voiceLang, productNameFn: productName });
                setLastVoiceText(spoken);
              }}
              className="px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer shrink-0"
              style={{ backgroundColor: 'var(--color-active-bg)', color: 'var(--color-active-fg)' }}
            >
              Replay
            </button>
          )}
        </div>
      )}

      {/* Main Retail Sales Entry Card */}
      <div className="erp-card overflow-visible w-full min-w-0">
        {/* Card Subheader */}
        <div
          className="px-3.5 py-1.5 border-b flex items-center justify-between text-xs font-bold rounded-t-xl"
          style={{
            backgroundColor: 'var(--color-surface-subtle)',
            borderColor: 'var(--color-border)',
          }}
        >
          <span>Retail Sales Entry</span>
          <span className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {loading ? 'Loading catalog...' : `${products.length} Active SKUs · ${customers.length} Accounts`}
          </span>
        </div>

        {/* Header Metadata Fields */}
        <div
          className="p-2.5 border-b grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2.5 items-end"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--color-ink-muted)' }}>
              Bill No
            </label>
            <div className="flex gap-1">
              <input
                type="text"
                readOnly
                value={billPrefix}
                className="w-14 rounded border px-2 py-1.5 text-xs font-mono-num font-bold text-center"
                style={{
                  borderColor: 'var(--color-border-strong)',
                  backgroundColor: 'var(--color-surface-subtle)',
                }}
              />
              <input
                type="text"
                readOnly
                value={nextBillSeq}
                className="flex-1 min-w-0 rounded border px-2 py-1.5 text-xs font-mono-num font-semibold"
                style={{
                  borderColor: 'var(--color-border-strong)',
                  backgroundColor: 'var(--color-surface-subtle)',
                }}
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--color-ink-muted)' }}>
              Bill Date
            </label>
            <input
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              className="w-full rounded border px-2.5 py-1.5 text-xs font-mono-num"
              style={{
                borderColor: 'var(--color-border-strong)',
                backgroundColor: 'var(--color-surface)',
              }}
            />
          </div>

          <div className="lg:col-span-4">
            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--color-ink-muted)' }}>
              Select Account
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full rounded border px-2.5 py-1.5 text-xs"
              style={{
                borderColor: 'var(--color-border-strong)',
                backgroundColor: 'var(--color-surface)',
              }}
            >
              <option value="">Walk-in Customer (Cash Account)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} · {c.phone}
                  {c.outstandingCredit > 0 ? ` (Due: ${formatINR(c.outstandingCredit)})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--color-ink-muted)' }}>
              Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded border px-2.5 py-1.5 text-xs font-mono-num"
              style={{
                borderColor: 'var(--color-border-strong)',
                backgroundColor: 'var(--color-surface)',
              }}
            />
          </div>

          <div className="lg:col-span-2 flex items-center h-[34px]">
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inclusiveOfTax}
                onChange={(e) => setInclusiveOfTax(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-ink)]"
              />
              <span>Inclusive of Tax</span>
            </label>
          </div>
        </div>

        {/* Spreadsheet-style Line Items Grid */}
        <div className="w-full border-b overflow-visible" style={{ borderColor: 'var(--color-border)' }}>
          <table className="w-full table-fixed text-xs border-collapse">
            <thead
              style={{ backgroundColor: 'var(--color-surface-subtle)', color: 'var(--color-ink)' }}
            >
              <tr className="border-b" style={{ borderColor: 'var(--color-border-strong)' }}>
                <th className="py-1.5 px-1 text-center w-[4.5%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>S.No</th>
                <th className="py-1.5 px-1.5 text-left w-[15%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Code</th>
                <th className="py-1.5 px-1.5 text-left w-[28.5%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Item Name</th>
                <th className="py-1.5 px-1 text-center w-[6%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Uqc</th>
                <th className="py-1.5 px-1.5 text-right w-[8%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Qty</th>
                <th className="py-1.5 px-1.5 text-right w-[10%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Price</th>
                <th className="py-1.5 px-1.5 text-right w-[7%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Disc %</th>
                <th className="py-1.5 px-1.5 text-right w-[7%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Tax %</th>
                <th className="py-1.5 px-1.5 text-right w-[10%] font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>Value</th>
                <th className="py-1.5 px-1 text-center w-[4%] font-bold"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const calc = computeRowNumbers(row);
                const q = (row.itemQuery || '').trim().toLowerCase();
                const suggestions =
                  activeDropdownIdx === idx
                    ? products
                        .filter(
                          (p) =>
                            !q ||
                            p.name.toLowerCase().includes(q) ||
                            productName(p).toLowerCase().includes(q) ||
                            (p.sku || '').toLowerCase().includes(q)
                        )
                        .slice(0, 8)
                    : [];

                return (
                  <tr
                    key={row.rowKey}
                    onClick={() => setFocusedRowIdx(idx)}
                    className="border-b transition-colors"
                    style={{
                      borderColor: 'var(--color-border)',
                      backgroundColor:
                        focusedRowIdx === idx ? 'var(--color-surface-hover)' : 'var(--color-surface)',
                    }}
                  >
                    <td
                      className="px-2 py-1 text-center font-mono-num font-semibold border-r"
                      style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
                    >
                      {idx + 1}
                    </td>

                    {/* Code + Lookup button */}
                    <td className="px-1.5 py-1 border-r" style={{ borderColor: 'var(--color-border)' }}>
                      <div className="flex items-center gap-1">
                        <input
                          ref={setCellRef(idx, 'code')}
                          type="text"
                          value={row.code}
                          placeholder="SKU / Code"
                          onFocus={() => setFocusedRowIdx(idx)}
                          onChange={(e) => updateRowField(idx, 'code', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCodeMatch(idx, row.code);
                            }
                          }}
                          className="w-full min-w-0 bg-transparent px-1.5 py-1 text-xs font-mono-num outline-none focus:ring-1 focus:ring-[var(--color-ink)] rounded"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLookupRowIdx(idx);
                            setLookupQuery(row.code || '');
                          }}
                          title="Search item catalog"
                          className="p-1 rounded hover:bg-[var(--color-surface-subtle)] cursor-pointer shrink-0"
                          style={{ color: 'var(--color-ink-muted)' }}
                        >
                          <Search className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Item Name autocomplete */}
                    <td className="px-1.5 py-1 border-r relative" style={{ borderColor: 'var(--color-border)' }}>
                      <input
                        ref={setCellRef(idx, 'itemName')}
                        type="text"
                        value={row.itemQuery}
                        placeholder="Type grocery item name..."
                        onFocus={() => {
                          setFocusedRowIdx(idx);
                          setActiveDropdownIdx(idx);
                          setHighlightedSuggestionIdx(0);
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setActiveDropdownIdx((cur) => (cur === idx ? null : cur));
                          }, 180);
                        }}
                        onChange={(e) => {
                          updateRowField(idx, 'itemQuery', e.target.value);
                          setActiveDropdownIdx(idx);
                          setHighlightedSuggestionIdx(0);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown' && suggestions.length > 0) {
                            e.preventDefault();
                            setHighlightedSuggestionIdx((i) => Math.min(suggestions.length - 1, i + 1));
                          } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
                            e.preventDefault();
                            setHighlightedSuggestionIdx((i) => Math.max(0, i - 1));
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (activeDropdownIdx === idx && suggestions.length > 0) {
                              const picked = suggestions[highlightedSuggestionIdx] || suggestions[0];
                              assignProductToRow(idx, picked);
                            } else if (row.productId) {
                              focusCell(idx, 'qty');
                            }
                          }
                        }}
                        className="w-full bg-transparent px-1.5 py-1 text-xs outline-none focus:ring-1 focus:ring-[var(--color-ink)] rounded"
                      />
                      {activeDropdownIdx === idx && suggestions.length > 0 && (
                        <div
                          className="absolute left-0 right-0 top-full mt-0.5 z-30 rounded-lg border shadow-lg max-h-52 overflow-y-auto"
                          style={{
                            backgroundColor: 'var(--color-surface)',
                            borderColor: 'var(--color-border-strong)',
                          }}
                        >
                          {suggestions.map((p, sIdx) => (
                            <button
                              key={p.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                assignProductToRow(idx, p);
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs flex items-center justify-between gap-2 hover:bg-[var(--color-surface-hover)] cursor-pointer border-b last:border-b-0"
                              style={{
                                borderColor: 'var(--color-border)',
                                backgroundColor:
                                  sIdx === highlightedSuggestionIdx ? 'var(--color-surface-hover)' : 'transparent',
                              }}
                            >
                              <div className="min-w-0">
                                <div className="font-semibold truncate">{productName(p)}</div>
                                <div className="text-[10px] font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
                                  {p.sku} · Stock: {p.availableStock} {p.unit?.shortCode} · GST {p.taxRate}%
                                  {p.position || p.rack ? ` · ${p.position || p.rack}` : ''}
                                </div>
                              </div>
                              <div className="font-mono-num font-bold shrink-0">
                                {formatINR(p.sellingPrice)}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Uqc */}
                    <td
                      className="px-2 py-1 text-center font-mono-num border-r"
                      style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
                    >
                      {row.uqc || '—'}
                    </td>

                    {/* Qty */}
                    <td className="px-1.5 py-1 border-r" style={{ borderColor: 'var(--color-border)' }}>
                      <input
                        ref={setCellRef(idx, 'qty')}
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!row.productId}
                        value={row.qty}
                        onChange={(e) => updateRowField(idx, 'qty', e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            focusCell(idx, 'price');
                          }
                        }}
                        className="w-full bg-transparent px-1.5 py-1 text-xs text-right font-mono-num outline-none focus:ring-1 focus:ring-[var(--color-ink)] rounded"
                      />
                    </td>

                    {/* Price */}
                    <td className="px-1.5 py-1 border-r" style={{ borderColor: 'var(--color-border)' }}>
                      <input
                        ref={setCellRef(idx, 'price')}
                        type="number"
                        min="0"
                        step="0.01"
                        disabled={!row.productId}
                        value={row.price}
                        onChange={(e) => updateRowField(idx, 'price', e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            focusCell(idx, 'discPct');
                          }
                        }}
                        className="w-full bg-transparent px-1.5 py-1 text-xs text-right font-mono-num outline-none focus:ring-1 focus:ring-[var(--color-ink)] rounded"
                      />
                    </td>

                    {/* Disc % */}
                    <td className="px-1.5 py-1 border-r" style={{ borderColor: 'var(--color-border)' }}>
                      <input
                        ref={setCellRef(idx, 'discPct')}
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        disabled={!row.productId}
                        value={row.discPct}
                        onChange={(e) => updateRowField(idx, 'discPct', e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            focusCell(idx, 'taxPct');
                          }
                        }}
                        className="w-full bg-transparent px-1.5 py-1 text-xs text-right font-mono-num outline-none focus:ring-1 focus:ring-[var(--color-ink)] rounded"
                      />
                    </td>

                    {/* Tax % */}
                    <td className="px-1.5 py-1 border-r" style={{ borderColor: 'var(--color-border)' }}>
                      <input
                        ref={setCellRef(idx, 'taxPct')}
                        type="number"
                        min="0"
                        max="28"
                        step="0.5"
                        disabled={!row.productId}
                        value={row.taxPct}
                        onChange={(e) => updateRowField(idx, 'taxPct', e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (idx === rows.length - 1) {
                              setRows((prev) => [...prev, createEmptyRow(prev.length)]);
                            }
                            focusCell(idx + 1, 'code');
                          }
                        }}
                        className="w-full bg-transparent px-1.5 py-1 text-xs text-right font-mono-num outline-none focus:ring-1 focus:ring-[var(--color-ink)] rounded"
                      />
                    </td>

                    {/* Value */}
                    <td className="px-2 py-1 text-right font-mono-num font-bold border-r" style={{ borderColor: 'var(--color-border)' }}>
                      {row.productId ? calc.value.toFixed(2) : ''}
                    </td>

                    {/* Clear / Remove row */}
                    <td className="px-1 py-1 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearRow(idx);
                        }}
                        title="Clear row"
                        className="p-1 rounded hover:bg-[var(--color-danger-soft)] cursor-pointer text-[var(--color-ink-muted)] hover:text-[var(--color-danger)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div
          className="px-3 py-1.5 border-b flex items-center justify-between text-[11px]"
          style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, createEmptyRow(prev.length)])}
            className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Add Row
          </button>
          <span style={{ color: 'var(--color-ink-muted)' }}>
            Keyboard Flow: Press <strong>Enter</strong> to move Code → Item Name → Qty → Price → Disc % → Tax % → Next Row
          </span>
        </div>

        {/* Bottom Split: Left Tabs + Counters + Actions | Right GST Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Bottom Left (7 cols) */}
          <div className="lg:col-span-7 p-4 flex flex-col justify-between gap-4 border-b lg:border-b-0 lg:border-r" style={{ borderColor: 'var(--color-border)' }}>
            <div>
              <div className="flex flex-wrap gap-1 border-b pb-2 mb-3" style={{ borderColor: 'var(--color-border)' }}>
                {[
                  { id: 'product', label: 'Product Check' },
                  { id: 'address', label: 'Address' },
                  { id: 'payment', label: 'Payment' },
                  { id: 'transport', label: 'Transport / Delivery' },
                  { id: 'notes', label: 'Notes' },
                ].map((tb) => {
                  const active = detailTab === tb.id;
                  return (
                    <button
                      key={tb.id}
                      type="button"
                      onClick={() => setDetailTab(tb.id)}
                      className="px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--color-active-bg)' : 'transparent',
                        color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                      }}
                    >
                      {tb.label}
                    </button>
                  );
                })}
              </div>

              {detailTab === 'product' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>Storage Rack</div>
                    <div className="rounded border px-2 py-1.5 font-semibold flex items-center gap-1 truncate" style={{ borderColor: 'var(--color-border)' }}>
                      <MapPin className="h-3 w-3 shrink-0" style={{ color: 'var(--color-accent-text)' }} />
                      <span className="truncate">{displayRackPosition}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>Rack No</div>
                    <div className="rounded border px-2 py-1.5 font-mono-num font-bold flex items-center justify-between gap-1" style={{ borderColor: 'var(--color-border)' }}>
                      <span>{focusedProduct?.rackNo || '—'}</span>
                      {focusedProduct && (
                        <button
                          type="button"
                          onClick={() => {
                            const spoken = announceProductLocation(focusedProduct, { lang: voiceLang, productNameFn: productName });
                            setLastVoiceText(spoken);
                          }}
                          title="Announce rack location"
                          className="cursor-pointer hover:opacity-75"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>Available Stock</div>
                    <div className="rounded border px-2 py-1.5 font-mono-num font-semibold" style={{ borderColor: 'var(--color-border)' }}>
                      {focusedProduct ? `${focusedProduct.availableStock} ${focusedProduct.unit?.shortCode || ''}` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>MRP</div>
                    <div className="rounded border px-2 py-1.5 font-mono-num font-semibold" style={{ borderColor: 'var(--color-border)' }}>
                      {focusedProduct ? formatINR(focusedProduct.mrp) : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>HSN Code</div>
                    <div className="rounded border px-2 py-1.5 font-mono-num" style={{ borderColor: 'var(--color-border)' }}>
                      {focusedProduct?.hsnCode || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>Nearest Expiry</div>
                    <div className="rounded border px-2 py-1.5 font-mono-num truncate" style={{ borderColor: 'var(--color-border)' }}>
                      {focusedProduct?.nearestExpiry ? formatDateIN(focusedProduct.nearestExpiry) : 'Non-perishable'}
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'address' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>Customer Name &amp; Phone</div>
                    <div className="rounded border px-2.5 py-1.5" style={{ borderColor: 'var(--color-border)' }}>
                      {selectedCustomer ? `${selectedCustomer.fullName} (${selectedCustomer.phone})` : 'Walk-in Cash Customer'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>Delivery / Billing Address</div>
                    <div className="rounded border px-2.5 py-1.5 truncate" style={{ borderColor: 'var(--color-border)' }}>
                      {selectedCustomer?.addresses?.[0]
                        ? `${selectedCustomer.addresses[0].line1}, ${selectedCustomer.addresses[0].city} - ${selectedCustomer.addresses[0].pincode}`
                        : 'Counter Billing — 116/106, UDUMALAI ROAD, DHARAPURAM'}
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'payment' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>
                      Payment Mode
                    </label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="w-full rounded border px-2.5 py-1.5 text-xs font-semibold"
                      style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI / QR</option>
                      <option value="CARD">Card</option>
                      <option value="CREDIT">Credit Account</option>
                    </select>
                  </div>
                  {paymentMode === 'CASH' ? (
                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>
                        Cash Tendered (Change: {formatINR(cashChangeDue)})
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder={summary.netAmount.toFixed(2)}
                        value={cashTendered}
                        onChange={(e) => setCashTendered(e.target.value)}
                        className="w-full rounded border px-2.5 py-1.5 text-xs font-mono-num"
                        style={{ borderColor: 'var(--color-border-strong)' }}
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>
                        Transaction Ref / UTR
                      </label>
                      <input
                        type="text"
                        placeholder="UPI / Card / Ledger Ref"
                        value={paymentRef}
                        onChange={(e) => setPaymentRef(e.target.value)}
                        className="w-full rounded border px-2.5 py-1.5 text-xs font-mono-num"
                        style={{ borderColor: 'var(--color-border-strong)' }}
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>
                      Extra Bill Discount (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={billDiscExtra}
                      onChange={(e) => setBillDiscExtra(e.target.value)}
                      className="w-full rounded border px-2.5 py-1.5 text-xs font-mono-num"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    />
                  </div>
                </div>
              )}

              {detailTab === 'transport' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>
                      Dispatch Mode
                    </label>
                    <select
                      value={fulfillmentType}
                      onChange={(e) => setFulfillmentType(e.target.value)}
                      className="w-full rounded border px-2.5 py-1.5 text-xs"
                      style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
                    >
                      <option value="COUNTER_PICKUP">Counter Pickup</option>
                      <option value="HOME_DELIVERY">Local Home Delivery</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>
                      Delivery Staff / Vehicle Note
                    </label>
                    <input
                      type="text"
                      placeholder="E.g. Auto / Boy name"
                      value={transportAgent}
                      onChange={(e) => setTransportAgent(e.target.value)}
                      className="w-full rounded border px-2.5 py-1.5 text-xs"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    />
                  </div>
                </div>
              )}

              {detailTab === 'notes' && (
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--color-ink-muted)' }}>
                    Invoice / Packing Notes
                  </label>
                  <input
                    type="text"
                    placeholder="E.g. Pack rice & oil separately..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded border px-2.5 py-1.5 text-xs"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
              )}
            </div>

            {/* Totals Counter + Clear / Save Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex items-center gap-6 text-xs">
                <div>
                  <span className="font-bold">Total Item</span>{' '}
                  <span className="font-mono-num font-bold text-sm ml-1">{summary.totalItems}</span>
                </div>
                <div>
                  <span className="font-bold">Total Qty</span>{' '}
                  <span className="font-mono-num font-bold text-sm ml-1">{summary.totalQty}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={handleClearBill}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </Button>
                <Button variant="secondary" size="sm" loading={submitting} onClick={() => handleSaveBill(true)}>
                  <Printer className="h-3.5 w-3.5" />
                  Save &amp; Print
                </Button>
                <Button variant="primary" size="sm" loading={submitting} onClick={() => handleSaveBill(false)}>
                  <Save className="h-3.5 w-3.5" />
                  Save
                </Button>
              </div>
            </div>
          </div>

          {/* Bottom Right: GST Breakdown Panel (5 cols) */}
          <div className="lg:col-span-5 p-3.5 text-xs" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
            <div className="border rounded-lg overflow-hidden" style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}>
              {[
                { label: 'Sub Total', val: summary.subTotal.toFixed(2) },
                { label: 'Discount', val: summary.totalDiscount.toFixed(2) },
              ].map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-12 border-b items-center"
                  style={{ borderColor: 'var(--color-border)' }}
                >
                  <div className="col-span-6 px-3 py-1.5 font-semibold border-r" style={{ borderColor: 'var(--color-border)' }}>
                    {row.label}
                  </div>
                  <div className="col-span-6 px-3 py-1.5 text-right font-mono-num">{row.val}</div>
                </div>
              ))}

              {/* Editable Freight Charges */}
              <div className="grid grid-cols-12 border-b items-center" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-6 px-3 py-1.5 font-semibold border-r" style={{ borderColor: 'var(--color-border)' }}>
                  Freight Charges
                </div>
                <div className="col-span-6 px-2 py-1">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={freightCharges}
                    onChange={(e) => setFreightCharges(e.target.value)}
                    className="w-full text-right font-mono-num text-xs px-1 py-0.5 rounded border"
                    style={{ borderColor: 'var(--color-border)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-12 border-b items-center" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-6 px-3 py-1.5 font-semibold border-r" style={{ borderColor: 'var(--color-border)' }}>
                  Taxable Value
                </div>
                <div className="col-span-6 px-3 py-1.5 text-right font-mono-num">{summary.taxableValue.toFixed(2)}</div>
              </div>

              <div className="grid grid-cols-12 border-b items-center" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-6 px-3 py-1.5 font-semibold border-r" style={{ borderColor: 'var(--color-border)' }}>
                  CGST
                </div>
                <div className="col-span-6 px-3 py-1.5 text-right font-mono-num">{summary.cgst.toFixed(2)}</div>
              </div>

              <div className="grid grid-cols-12 border-b items-center" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-6 px-3 py-1.5 font-semibold border-r" style={{ borderColor: 'var(--color-border)' }}>
                  SGST
                </div>
                <div className="col-span-6 px-3 py-1.5 text-right font-mono-num">{summary.sgst.toFixed(2)}</div>
              </div>

              <div className="grid grid-cols-12 border-b items-center" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-6 px-3 py-1.5 font-semibold border-r flex items-center justify-between" style={{ borderColor: 'var(--color-border)' }}>
                  <span>IGST</span>
                  <label className="inline-flex items-center gap-1 text-[10px] font-normal cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isIgst}
                      onChange={(e) => setIsIgst(e.target.checked)}
                      className="h-3 w-3 accent-[var(--color-ink)]"
                    />
                    Inter-state
                  </label>
                </div>
                <div className="col-span-6 px-3 py-1.5 text-right font-mono-num">{summary.igst.toFixed(2)}</div>
              </div>

              <div className="grid grid-cols-12 border-b items-center" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-6 px-3 py-1.5 font-semibold border-r flex items-center justify-between" style={{ borderColor: 'var(--color-border)' }}>
                  <span>Round off</span>
                  <input
                    type="checkbox"
                    checked={autoRoundOff}
                    onChange={(e) => setAutoRoundOff(e.target.checked)}
                    title="Auto round off to nearest rupee"
                    className="h-3 w-3 accent-[var(--color-ink)] cursor-pointer"
                  />
                </div>
                <div className="col-span-6 px-3 py-1.5 text-right font-mono-num">
                  {summary.roundOff >= 0 ? `+${summary.roundOff.toFixed(2)}` : summary.roundOff.toFixed(2)}
                </div>
              </div>

              <div
                className="grid grid-cols-12 items-center"
                style={{ backgroundColor: 'var(--color-ink)', color: 'var(--color-surface)' }}
              >
                <div className="col-span-6 px-3 py-2 font-bold text-sm">Net Amount</div>
                <div className="col-span-6 px-3 py-2 text-right font-mono-num font-bold text-base">
                  {formatINR(summary.netAmount)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Product Lookup Modal */}
      <Modal
        open={lookupRowIdx !== null}
        onClose={() => setLookupRowIdx(null)}
        title="Select Grocery Item"
        size="lg"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--color-ink-muted)' }} />
            <input
              type="text"
              autoFocus
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Search by item name, SKU, or barcode..."
              className="w-full rounded-lg border pl-9 pr-3 py-2 text-sm"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="max-h-72 overflow-y-auto divide-y border rounded-lg" style={{ borderColor: 'var(--color-border)' }}>
            {lookupFiltered.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={Number(p.availableStock || 0) <= 0}
                onClick={() => {
                  assignProductToRow(lookupRowIdx, p);
                  setLookupRowIdx(null);
                }}
                className="w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-[var(--color-surface-hover)] disabled:opacity-45 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-semibold truncate">{productName(p)}</div>
                  <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    {p.sku} · GST {p.taxRate}% · MRP {formatINR(p.mrp)}
                    {p.position || p.rack ? ` · ${p.position || p.rack}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone={p.availableStock > 0 ? 'success' : 'danger'}>
                    {p.availableStock} {p.unit?.shortCode}
                  </Badge>
                  <span className="font-mono-num font-bold">{formatINR(p.sellingPrice)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeScanned}
      />

      {/* Completed Invoice Receipt Modal */}
      <Modal
        open={Boolean(completedSale)}
        onClose={() => setCompletedSale(null)}
        title={`Invoice ${completedSale?.invoiceNumber || ''}`}
        subtitle={completedSale ? `Saved on ${formatDateTimeIN(completedSale.createdAt)} · FEFO stock deducted` : ''}
        size="md"
      >
        {completedSale && (
          <div className="space-y-4">
            <div className="no-print flex items-center gap-3 p-3 rounded-lg" style={{ backgroundColor: 'var(--color-success-soft)' }}>
              <CheckCircle2 className="h-5 w-5 shrink-0" style={{ color: 'var(--color-success)' }} />
              <div className="text-xs">
                <div className="font-bold">Bill {completedSale.invoiceNumber} Saved</div>
                <div style={{ color: 'var(--color-ink-muted)' }}>
                  Stock deducted &amp; Owner daily sales updated
                </div>
              </div>
            </div>

            <ThermalReceipt sale={completedSale} settings={settings} />

            <div className="no-print flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setCompletedSale(null)}>
                <PackageCheck className="h-4 w-4" />
                Next Bill
              </Button>
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Print Receipt
              </Button>
              <Button
                variant="primary"
                onClick={() => handleDownloadPdf(completedSale)}
              >
                <FileDown className="h-4 w-4" />
                Download PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
