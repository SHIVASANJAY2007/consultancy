import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  Search,
  Camera,
  Plus,
  Minus,
  Trash2,
  UserCheck,
  Printer,
  FileDown,
  CreditCard,
  Banknote,
  Smartphone,
  BookOpenCheck,
  Split,
  CheckCircle2,
  ShoppingCart,
  Mic,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateTimeIN } from '../../utils/formatters';
import { downloadSaleInvoicePdf } from '../../utils/exportUtils';
import { announceProductLocation, buildRackAnnouncement } from '../../utils/voiceAssistant';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { BarcodeScannerModal } from '../../components/ui/BarcodeScannerModal';
import { ThermalReceipt } from '../../components/ui/ThermalReceipt';
import { SmsPickingPanel } from './SmsPickingPanel';
import { getProductImageUrl } from '../../utils/productImages';

const PAYMENT_OPTIONS = [
  { id: 'CASH', label: 'Cash', icon: Banknote, color: 'var(--color-cash)' },
  { id: 'UPI', label: 'UPI / QR', icon: Smartphone, color: 'var(--color-upi)' },
  { id: 'CARD', label: 'Card', icon: CreditCard, color: 'var(--color-card)' },
  { id: 'CREDIT', label: 'Credit', icon: BookOpenCheck, color: 'var(--color-credit)' },
  { id: 'SPLIT', label: 'Split', icon: Split, color: 'var(--color-ink)' },
];

export function PosPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { t, lang, productName, categoryName, unitCode } = useLanguage();
  const searchInputRef = useRef(null);

  // Instant Rack Voice Assistant (matching DHARSHAN mechanism)
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceLang, setVoiceLang] = useState(() => (lang === 'ta' ? 'ta' : 'en'));
  const [lastVoiceText, setLastVoiceText] = useState('');
  const [lastSpokenProduct, setLastSpokenProduct] = useState(null);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [flashedProductId, setFlashedProductId] = useState(null);

  // Cart & Billing state
  const [cart, setCart] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [discountType, setDiscountType] = useState('amount'); // amount | percent
  const [discountInput, setDiscountInput] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [cashTendered, setCashTendered] = useState('');
  const [splitPayments, setSplitPayments] = useState({ CASH: 0, UPI: 0, CARD: 0, CREDIT: 0 });
  const [paymentRef, setPaymentRef] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => `POS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  const [submitting, setSubmitting] = useState(false);

  // Completed Receipt & SMS Picking modal
  const [completedSale, setCompletedSale] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [pickingSession, setPickingSession] = useState(null);
  const [pickingOpen, setPickingOpen] = useState(false);

  const loadPosData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes, custRes, setRes] = await Promise.all([
        api.get('/products?limit=250&isActive=true'),
        api.get('/categories?activeOnly=true'),
        api.get('/customers?limit=250'),
        api.get('/settings'),
      ]);
      setProducts(prodRes.data.data || []);
      setCategories(catRes.data.data || []);
      setCustomers(custRes.data.data || []);
      setSettings(setRes.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to initialize POS'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => String(c.id) === String(selectedCustomerId)) || null,
    [customers, selectedCustomerId]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory && String(p.categoryId) !== String(selectedCategory)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        productName(p).toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCategory, productName]);

  const triggerProductVoice = useCallback(
    (product, targetLang = voiceLang) => {
      if (!product) return;
      setLastSpokenProduct(product);
      if (voiceEnabled) {
        const spoken = announceProductLocation(product, {
          lang: targetLang,
          productNameFn: productName,
        });
        setLastVoiceText(spoken);
      } else {
        setLastVoiceText(
          buildRackAnnouncement(product, {
            lang: targetLang,
            productNameFn: productName,
          })
        );
      }
    },
    [voiceEnabled, voiceLang, productName]
  );

  const handleVoiceLangChange = (nextLang) => {
    setVoiceLang(nextLang);
    if (lastSpokenProduct) {
      triggerProductVoice(lastSpokenProduct, nextLang);
    }
  };

  const addToCart = useCallback((product) => {
    if (product.availableStock <= 0) {
      toast.error(`${product.name} is out of stock (or only expired stock exists).`);
      return;
    }
    setFlashedProductId(product.id);
    setTimeout(() => setFlashedProductId((cur) => (cur === product.id ? null : cur)), 380);

    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        if (existing.quantity + 1 > product.availableStock) {
          toast.error(`Only ${product.availableStock} ${product.unit?.shortCode || ''} available in non-expired batches.`);
          return prev;
        }
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { product, quantity: 1, discountAmount: 0 }];
    });
    triggerProductVoice(product);
  }, [toast, triggerProductVoice]);

  const handleBarcodeLookup = async (code) => {
    try {
      const res = await api.get(`/products/lookup/${encodeURIComponent(code)}`);
      addToCart(res.data.data);
      setSearch('');
      toast.success(`Added ${res.data.data.name}`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Barcode ${code} not found`));
    }
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && search.trim()) {
      const exact = products.find(
        (p) => p.barcode === search.trim() || p.sku.toLowerCase() === search.trim().toLowerCase()
      );
      if (exact) {
        e.preventDefault();
        addToCart(exact);
        setSearch('');
      } else if (filteredProducts.length === 1) {
        e.preventDefault();
        addToCart(filteredProducts[0]);
        setSearch('');
      }
    }
  };

  const updateCartQty = (productId, nextQty) => {
    const qty = Number(nextQty);
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((c) => {
        if (c.product.id !== productId) return c;
        if (qty > c.product.availableStock) {
          toast.error(`Max available stock is ${c.product.availableStock}`);
          return c;
        }
        return { ...c, quantity: qty };
      })
    );
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxAmount = 0;

    cart.forEach(({ product, quantity, discountAmount }) => {
      const gross = quantity * Number(product.sellingPrice);
      const disc = Math.min(gross, Number(discountAmount || 0));
      const net = gross - disc;
      const tax = (net * Number(product.taxRate || 0)) / 100;
      subtotal += net;
      taxAmount += tax;
    });

    const rawDisc = Number(discountInput || 0);
    const computedBillDisc = discountType === 'percent'
      ? (subtotal * Math.min(100, Math.max(0, rawDisc))) / 100
      : Math.max(0, rawDisc);
    const safeBillDisc = Math.min(subtotal, computedBillDisc);

    const pointValue = Number(settings?.loyaltyPointValueInr || 1);
    const loyaltyDisc = Math.min(
      subtotal - safeBillDisc + taxAmount,
      Number(redeemPoints || 0) * pointValue
    );
    const totalAmount = Math.max(0, subtotal - safeBillDisc + taxAmount - loyaltyDisc);

    return {
      subtotal: Number(subtotal.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      billDiscount: Number(safeBillDisc.toFixed(2)),
      loyaltyDiscount: Number(loyaltyDisc.toFixed(2)),
      totalAmount: Number(totalAmount.toFixed(2)),
    };
  }, [cart, discountType, discountInput, redeemPoints, settings]);

  const cashChangeDue = useMemo(() => {
    const tendered = Number(cashTendered || 0);
    if (!cashTendered || tendered <= totals.totalAmount) return 0;
    return Number((tendered - totals.totalAmount).toFixed(2));
  }, [cashTendered, totals.totalAmount]);

  const handleCheckout = useCallback(async () => {
    if (cart.length === 0) {
      toast.error('Add at least one item to bill.');
      return;
    }

    let payments = [];
    if (paymentMode === 'SPLIT') {
      payments = Object.entries(splitPayments)
        .filter(([, amt]) => Number(amt) > 0)
        .map(([method, amt]) => ({ method, amount: Number(amt) }));
      const sum = payments.reduce((s, p) => s + p.amount, 0);
      if (Math.abs(sum - totals.totalAmount) > 0.05) {
        toast.error(`Split payments sum (${formatINR(sum)}) must equal ${formatINR(totals.totalAmount)}`);
        return;
      }
    } else {
      payments = [
        {
          method: paymentMode,
          amount: totals.totalAmount,
          reference: paymentRef || null,
        },
      ];
    }

    if (payments.some((p) => p.method === 'CREDIT') && !selectedCustomerId) {
      toast.error('Please select a registered customer for Credit payment.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/pos/checkout', {
        idempotencyKey,
        customerId: selectedCustomerId ? Number(selectedCustomerId) : null,
        discountAmount: totals.billDiscount,
        redeemPoints: Number(redeemPoints || 0),
        items: cart.map((c) => ({
          productId: c.product.id,
          quantity: c.quantity,
          discountAmount: Number(c.discountAmount || 0),
        })),
        payments,
      });

      const createdSale = res.data.data;
      toast.success(`Invoice ${createdSale.invoiceNumber} generated`);
      setCompletedSale(createdSale);
      setCart([]);
      setDiscountInput('');
      setRedeemPoints(0);
      setCashTendered('');
      setPaymentRef('');
      setSplitPayments({ CASH: 0, UPI: 0, CARD: 0, CREDIT: 0 });
      setIdempotencyKey(`POS-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      try {
        if (createdSale.pickingSession) {
          setPickingSession(createdSale.pickingSession);
          setPickingOpen(true);
          setReceiptOpen(false);
        } else {
          const pickRes = await api.post(`/picking/sessions/from-sale/${createdSale.id}`);
          setPickingSession(pickRes.data.data);
          setPickingOpen(true);
          setReceiptOpen(false);
        }
      } catch {
        setReceiptOpen(true);
      }
      await loadPosData();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Checkout failed'));
    } finally {
      setSubmitting(false);
    }
  }, [cart, paymentMode, splitPayments, totals, paymentRef, selectedCustomerId, idempotencyKey, redeemPoints, toast, loadPosData]);

  // POS keyboard shortcuts (F2 search, F9 complete sale)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F9' && cart.length > 0 && !submitting) {
        e.preventDefault();
        handleCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cart.length, submitting, handleCheckout]);

  const downloadPdf = async (saleId, invoiceNumber) => {
    try {
      await downloadSaleInvoicePdf(saleId, invoiceNumber);
    } catch {
      toast.error('Failed to download PDF');
    }
  };

  return (
    <div className="space-y-4">
      {/* Live Rack & Voice Assistant Guidance Bar (DHARSHAN Mechanism) */}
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
          {lastSpokenProduct && (
            <button
              type="button"
              onClick={() => {
                const spoken = announceProductLocation(lastSpokenProduct, { lang: voiceLang, productNameFn: productName });
                setLastVoiceText(spoken);
              }}
              className="px-2.5 py-0.5 rounded text-[11px] font-semibold cursor-pointer shrink-0"
              style={{ backgroundColor: 'var(--color-active-bg)', color: 'var(--color-active-fg)' }}
            >
              Replay
            </button>
          )}
        </div>
      )}

      {/* Split Counter POS Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Catalog Panel (7 cols) */}
        <div className="lg:col-span-7 space-y-3 min-w-0">
          <div className="erp-card p-3.5 space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--color-ink-muted)' }} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={t('billing.searchPosPlaceholder')}
                  className="w-full rounded-lg border pl-9 pr-3 py-2 text-sm"
                  style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
                />
              </div>

              {/* Voice Assistant Controls (EN / தமிழ்) */}
              <div
                className="inline-flex items-center rounded-lg border p-0.5 gap-0.5"
                style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setVoiceEnabled((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors"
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
                  className="px-2 py-1.5 rounded text-[11px] font-semibold cursor-pointer"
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
                  className="px-2 py-1.5 rounded text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: voiceLang === 'ta' ? 'var(--color-accent)' : 'transparent',
                    color: voiceLang === 'ta' ? 'var(--color-accent-ink)' : 'var(--color-ink-muted)',
                  }}
                >
                  தமிழ்
                </button>
              </div>

              <Button variant="dark" onClick={() => setScannerOpen(true)}>
                <Camera className="h-4 w-4" /> {t('billing.scanBtn')}
              </Button>
            </div>

            {/* Category Filter Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer transition-colors"
                style={{
                  backgroundColor: selectedCategory === '' ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                  color: selectedCategory === '' ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                  borderColor: selectedCategory === '' ? 'var(--color-active-border)' : 'var(--color-border)',
                }}
              >
                All Items ({products.length})
              </button>
              {categories.map((c) => {
                const active = String(selectedCategory) === String(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategory(String(c.id))}
                    className="px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                      color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                      borderColor: active ? 'var(--color-active-border)' : 'var(--color-border)',
                    }}
                  >
                    {categoryName(c)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Grid */}
          {loading ? (
            <div className="grid-auto-cards">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="erp-card h-28 animate-pulse" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="erp-card p-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
              No matching active products found.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[calc(100vh-230px)] overflow-y-auto pr-1">
              {filteredProducts.map((p) => {
                const out = p.availableStock <= 0;
                const savings = Math.max(0, Number(p.mrp) - Number(p.sellingPrice));
                const flashed = flashedProductId === p.id;
                const posLabel = p.position || p.rack;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={out}
                    onClick={() => addToCart(p)}
                    className={`erp-card p-3 text-left flex flex-col justify-between gap-2 transition-all hover:border-[var(--color-ink)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      flashed ? 'animate-pos-flash' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <img
                          src={getProductImageUrl(p)}
                          alt={productName(p)}
                          className="w-11 h-9 rounded object-cover border shrink-0"
                          style={{ borderColor: 'var(--color-border)' }}
                        />
                        <span className="text-xs font-semibold leading-snug line-clamp-2 flex-1">{productName(p)}</span>
                        <Badge tone={out ? 'danger' : p.isLowStock ? 'warning' : 'success'}>
                          {p.availableStock} {unitCode(p.unit)}
                        </Badge>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                        <span>{p.sku}</span>
                        <span>·</span>
                        <span>GST {p.taxRate}%</span>
                        {posLabel && (
                          <>
                            <span>·</span>
                            <span style={{ color: 'var(--color-accent-text)' }}>{posLabel}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono-num text-sm font-bold" style={{ color: 'var(--color-ink)' }}>
                          {formatINR(p.sellingPrice)}
                        </span>
                        {savings > 0 && (
                          <span className="font-mono-num text-[10px] font-semibold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--color-accent-soft)', color: 'var(--color-accent-text)' }}>
                            Save {formatINR(savings)}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-[11px] line-through" style={{ color: 'var(--color-ink-muted)' }}>
                        {formatINR(p.mrp)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Live Billing Ledger (5 cols) */}
        <div className="lg:col-span-5 erp-card p-4 space-y-3.5 lg:sticky lg:top-16 min-w-0">
          <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--color-border)' }}>
            <div>
              <h2 className="text-base font-bold">
                {t('billing.billingItems', { count: cart.reduce((s, c) => s + Number(c.quantity), 0) })}
              </h2>
              <p className="text-xs font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
                {cart.length} line(s) · FEFO Batch Auto-Allocation
              </p>
            </div>
            {cart.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setCart([])} style={{ color: 'var(--color-danger)' }}>
                {t('billing.clearItems')}
              </Button>
            )}
          </div>

          {/* Customer Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium flex items-center gap-1.5" style={{ color: 'var(--color-ink-muted)' }}>
              <UserCheck className="h-3.5 w-3.5" /> {t('billing.customerOptional')}
            </label>
            <select
              value={selectedCustomerId}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                setRedeemPoints(0);
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm"
              style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
            >
              <option value="">{t('billing.walkIn')}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.phone}) {c.outstandingCredit > 0 ? `— Due ${formatINR(c.outstandingCredit)}` : ''}
                </option>
              ))}
            </select>

            {selectedCustomer && (
              <div
                className="rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border"
                style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
              >
                <span>
                  Loyalty: <strong>{selectedCustomer.loyalty?.pointsBalance || 0} pts</strong> ({selectedCustomer.loyalty?.tier || 'BRONZE'})
                </span>
                <span>
                  Credit Avail:{' '}
                  <strong className="font-mono-num">
                    {formatINR(Math.max(0, selectedCustomer.creditLimit - selectedCustomer.outstandingCredit))}
                  </strong>
                </span>
              </div>
            )}
          </div>

          {/* Cart Items */}
          <div className="max-h-56 overflow-y-auto divide-y border rounded-lg" style={{ borderColor: 'var(--color-border)' }}>
            {cart.length === 0 ? (
              <div className="p-7 text-center text-xs flex flex-col items-center gap-1.5" style={{ color: 'var(--color-ink-muted)' }}>
                <ShoppingCart className="h-7 w-7 opacity-25" />
                <span className="font-medium">{t('billing.emptyCart')}</span>
                <span>{t('billing.emptyCartHint')}</span>
              </div>
            ) : (
              cart.map(({ product, quantity }) => (
                <div key={product.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate">{productName(product)}</div>
                    <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                      {formatINR(product.sellingPrice)} × {quantity} (+{product.taxRate}% GST)
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCartQty(product.id, quantity - 1)}
                      className="p-1 rounded-md border hover:bg-[var(--color-surface-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--color-border)' }}
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min="0.1"
                      step={product.unit?.allowDecimal ? '0.25' : '1'}
                      value={quantity}
                      onChange={(e) => updateCartQty(product.id, e.target.value)}
                      className="w-12 text-center font-mono-num border rounded-md py-0.5 text-xs"
                      style={{ borderColor: 'var(--color-border)' }}
                    />
                    <button
                      type="button"
                      onClick={() => updateCartQty(product.id, quantity + 1)}
                      className="p-1 rounded-md border hover:bg-[var(--color-surface-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--color-border)' }}
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCartQty(product.id, 0)}
                      className="p-1 rounded-md cursor-pointer ml-1"
                      style={{ color: 'var(--color-danger)', backgroundColor: 'var(--color-danger-soft)', borderRadius: '4px' }}
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discount & Loyalty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {hasPermission('pos.discount') && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium">Bill Discount</label>
                  <div className="inline-flex rounded-md border overflow-hidden text-[10px] font-bold" style={{ borderColor: 'var(--color-border)' }}>
                    <button
                      type="button"
                      onClick={() => setDiscountType('amount')}
                      className="px-2 py-0.5 cursor-pointer"
                      style={{
                        backgroundColor: discountType === 'amount' ? 'var(--color-active-bg)' : 'transparent',
                        color: discountType === 'amount' ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                      }}
                    >
                      ₹
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountType('percent')}
                      className="px-2 py-0.5 cursor-pointer"
                      style={{
                        backgroundColor: discountType === 'percent' ? 'var(--color-active-bg)' : 'transparent',
                        color: discountType === 'percent' ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                      }}
                    >
                      %
                    </button>
                  </div>
                </div>
                <input
                  type="number"
                  min="0"
                  placeholder={discountType === 'percent' ? '0 %' : '0.00'}
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono-num"
                  style={{ borderColor: 'var(--color-border-strong)' }}
                />
              </div>
            )}
            {selectedCustomer?.loyaltyAccount && (
              <div>
                <label className="block text-[11px] font-medium mb-1">
                  Redeem Points (Max {selectedCustomer.loyaltyAccount.pointsBalance})
                </label>
                <input
                  type="number"
                  min="0"
                  max={selectedCustomer.loyaltyAccount.pointsBalance}
                  value={redeemPoints}
                  onChange={(e) => setRedeemPoints(e.target.value)}
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono-num"
                  style={{ borderColor: 'var(--color-border-strong)' }}
                />
              </div>
            )}
          </div>

          {/* Totals Ledger */}
          <div
            className="rounded-xl p-3 space-y-1 text-xs border"
            style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
          >
            <div className="flex justify-between">
              <span style={{ color: 'var(--color-ink-muted)' }}>{t('billing.subtotal')}</span>
              <span className="font-mono-num">{formatINR(totals.subtotal)}</span>
            </div>
            {totals.billDiscount > 0 && (
              <div className="flex justify-between" style={{ color: 'var(--color-success)' }}>
                <span>{t('billing.billDiscount')}</span>
                <span className="font-mono-num">-{formatINR(totals.billDiscount)}</span>
              </div>
            )}
            {totals.loyaltyDiscount > 0 && (
              <div className="flex justify-between" style={{ color: 'var(--color-success)' }}>
                <span>Loyalty Redeemed</span>
                <span className="font-mono-num">-{formatINR(totals.loyaltyDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span style={{ color: 'var(--color-ink-muted)' }}>{t('billing.gstTax')}</span>
              <span className="font-mono-num">{formatINR(totals.taxAmount)}</span>
            </div>
            <div
              className="flex justify-between pt-2 border-t text-base font-bold"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <span>{t('billing.grandTotal')}</span>
              <span className="font-mono-num" style={{ color: 'var(--color-ink)' }}>
                {formatINR(totals.totalAmount)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2">
            <div className="text-xs font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
              Payment Method
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {PAYMENT_OPTIONS.map((pm) => {
                const Icon = pm.icon;
                const active = paymentMode === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMode(pm.id)}
                    className="flex flex-col items-center justify-center gap-1 rounded-lg border py-2 px-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-all"
                    style={{
                      backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface)',
                      borderColor: active ? 'var(--color-active-border)' : 'var(--color-border)',
                      color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" style={{ color: active ? 'var(--color-active-fg)' : pm.color }} />
                    {t(`billing.paymentModes.${pm.id}`)}
                  </button>
                );
              })}
            </div>

            {paymentMode === 'CASH' && totals.totalAmount > 0 && (
              <div className="rounded-lg border p-2.5 space-y-2 text-xs" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: 'var(--color-ink-muted)' }}>Cash Received (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder={String(Math.ceil(totals.totalAmount))}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    className="w-28 text-right rounded border px-2 py-1 font-mono-num font-semibold"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCashTendered(String(totals.totalAmount))}
                    className="px-2 py-0.5 rounded border text-[11px] font-mono-num hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--color-border)' }}
                  >
                    Exact
                  </button>
                  {[100, 200, 500, 2000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCashTendered(String(amt))}
                      className="px-2 py-0.5 rounded border text-[11px] font-mono-num hover:bg-[var(--color-surface-hover)] cursor-pointer"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  {cashChangeDue > 0 && (
                    <span className="ml-auto font-mono-num font-bold" style={{ color: 'var(--color-success)' }}>
                      Change: {formatINR(cashChangeDue)}
                    </span>
                  )}
                </div>
              </div>
            )}

            {paymentMode === 'SPLIT' ? (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {['CASH', 'UPI', 'CARD', 'CREDIT'].map((m) => (
                  <div key={m}>
                    <label className="block text-[11px] mb-0.5">{m} (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={splitPayments[m]}
                      onChange={(e) => setSplitPayments((sp) => ({ ...sp, [m]: e.target.value }))}
                      className="w-full rounded-lg border px-2 py-1 text-xs font-mono-num"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    />
                  </div>
                ))}
              </div>
            ) : (
              (paymentMode === 'UPI' || paymentMode === 'CARD') && (
                <input
                  type="text"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  placeholder={`${paymentMode} transaction reference (optional)`}
                  className="w-full rounded-lg border px-3 py-1.5 text-xs"
                  style={{ borderColor: 'var(--color-border-strong)' }}
                />
              )
            )}
          </div>

          <Button
            size="lg"
            className="w-full"
            disabled={cart.length === 0}
            loading={submitting}
            onClick={handleCheckout}
          >
            <CheckCircle2 className="h-4 w-4" /> {t('billing.completeSale')} · {formatINR(totals.totalAmount)}
          </Button>
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeLookup}
      />

      {/* Completed Invoice Thermal Receipt Modal */}
      <Modal
        open={Boolean(completedSale) && receiptOpen}
        onClose={() => setReceiptOpen(false)}
        title={`Invoice ${completedSale?.invoiceNumber || ''}`}
        subtitle={completedSale ? `Completed on ${formatDateTimeIN(completedSale.createdAt)}` : ''}
        size="md"
      >
        {completedSale && (
          <div className="space-y-4">
            <ThermalReceipt sale={completedSale} settings={settings} />
            <div className="no-print flex flex-wrap justify-end gap-2">
              {pickingSession && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setReceiptOpen(false);
                    setPickingOpen(true);
                  }}
                >
                  <Mic className="h-4 w-4" /> SMS Voice Picking
                </Button>
              )}
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Receipt
              </Button>
              <Button onClick={() => downloadPdf(completedSale.id, completedSale.invoiceNumber)}>
                <FileDown className="h-4 w-4" /> Download PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Automatic SMS Voice-Guided Picking Modal */}
      <Modal
        open={Boolean(pickingSession) && pickingOpen}
        onClose={() => setPickingOpen(false)}
        title={`SMS Voice-Guided Picking — ${pickingSession?.invoiceNumber || ''}`}
        subtitle="Collect items from their registered rack locations using voice or on-screen controls"
        size="xl"
      >
        {pickingSession && (
          <SmsPickingPanel
            session={pickingSession}
            onSessionUpdated={(updated) => setPickingSession(updated)}
            onOpenReceipt={() => {
              setPickingOpen(false);
              setReceiptOpen(true);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
