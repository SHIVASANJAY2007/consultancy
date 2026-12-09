import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingCart,
  Search,
  User,
  LogOut,
  Plus,
  Minus,
  Truck,
  Store,
  PackageCheck,
  ArrowLeft,
  Sparkles,
  PhoneCall,
} from 'lucide-react';
import { shopApi, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateTimeIN } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { LanguageToggle } from '../../components/ui/LanguageToggle';
import { getProductImageUrl } from '../../utils/productImages';

export function StorefrontPage() {
  const toast = useToast();
  const { t, lang, productName, categoryName, brandName } = useLanguage();
  const [catalog, setCatalog] = useState({ store: {}, categories: [], products: [] });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('');

  const [customer, setCustomer] = useState(() => {
    try {
      const c = localStorage.getItem('smartmart_customer_profile');
      return c ? JSON.parse(c) : null;
    } catch {
      return null;
    }
  });

  const [cart, setCart] = useState([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // login | register
  const [authForm, setAuthForm] = useState({ fullName: '', phone: '', email: '', password: '' });
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [myOrders, setMyOrders] = useState([]);

  // Checkout fields
  const [fulfillmentType, setFulfillmentType] = useState('DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [addressId, setAddressId] = useState('');
  const [newAddress, setNewAddress] = useState({ line1: '', city: 'Coimbatore', pincode: '' });
  const [placingOrder, setPlacingOrder] = useState(false);

  const loadCatalog = async () => {
    setLoading(true);
    try {
      const res = await shopApi.get('/storefront/catalog');
      setCatalog(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load store catalog'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  useEffect(() => {
    if (customer?.addresses?.length && !addressId) {
      setAddressId(String(customer.addresses[0].id));
    }
  }, [customer, addressId]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.products.filter((p) => {
      if (selectedCat && String(p.categoryId) !== String(selectedCat)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        productName(p).toLowerCase().includes(q) ||
        (p.category?.name || '').toLowerCase().includes(q) ||
        categoryName(p.category).toLowerCase().includes(q)
      );
    });
  }, [catalog.products, search, selectedCat, productName, categoryName]);

  const cartQtyById = useMemo(() => {
    const map = new Map();
    cart.forEach((c) => map.set(c.product.id, c.quantity));
    return map;
  }, [cart]);

  const addToCart = (p) => {
    if (!p.inStock) return;
    setCart((prev) => {
      const ex = prev.find((c) => c.product.id === p.id);
      if (ex) {
        if (ex.quantity + 1 > p.availableStock) {
          toast.error(`Only ${p.availableStock} available right now.`);
          return prev;
        }
        return prev.map((c) => (c.product.id === p.id ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { product: p, quantity: 1 }];
    });
    toast.success(`Added ${p.name}`);
  };

  const updateQty = (productId, qty) => {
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

  const freeThreshold = Number(catalog.store.freeDeliveryThreshold || 500);

  const cartSummary = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    cart.forEach(({ product, quantity }) => {
      const s = quantity * product.sellingPrice;
      const t = (s * product.taxRate) / 100;
      subtotal += s;
      tax += t;
    });
    const fee =
      fulfillmentType === 'DELIVERY' && subtotal > 0 && subtotal < freeThreshold
        ? Number(catalog.store.deliveryFee || 30)
        : 0;
    const remainingForFreeDelivery = Math.max(0, Number((freeThreshold - subtotal).toFixed(2)));
    return {
      subtotal: Number(subtotal.toFixed(2)),
      tax: Number(tax.toFixed(2)),
      fee,
      remainingForFreeDelivery,
      total: Number((subtotal + tax + fee).toFixed(2)),
    };
  }, [cart, fulfillmentType, catalog.store, freeThreshold]);

  const totalCartCount = cart.reduce((s, c) => s + c.quantity, 0);

  const handleAuth = async (e) => {
    e.preventDefault();
    try {
      const endpoint = authMode === 'login' ? '/storefront/login' : '/storefront/register';
      const payload =
        authMode === 'login'
          ? { phoneOrEmail: authForm.phone, password: authForm.password }
          : authForm;
      const res = await shopApi.post(endpoint, payload);
      const { token, customer: profile } = res.data.data;
      localStorage.setItem('smartmart_customer_token', token);
      localStorage.setItem('smartmart_customer_profile', JSON.stringify(profile));
      setCustomer(profile);
      setAuthModalOpen(false);
      toast.success(`Welcome, ${profile.fullName}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const loadMyOrders = async () => {
    try {
      const res = await shopApi.get('/storefront/orders');
      setMyOrders(res.data.data || []);
      setOrdersOpen(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!customer) {
      setAuthModalOpen(true);
      toast.info('Please sign in or register to complete your order.');
      return;
    }
    setPlacingOrder(true);
    try {
      const payload = {
        fulfillmentType,
        paymentMethod,
        addressId: fulfillmentType === 'DELIVERY' && addressId ? Number(addressId) : null,
        newAddress:
          fulfillmentType === 'DELIVERY' && !addressId
            ? { label: 'Home', line1: newAddress.line1, city: newAddress.city, pincode: newAddress.pincode, state: 'Tamil Nadu' }
            : null,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      };
      const res = await shopApi.post('/storefront/orders', payload);
      toast.success(`Order ${res.data.data.orderNumber} placed!`);
      setCart([]);
      setCartOpen(false);
      loadCatalog();
      loadMyOrders();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPlacingOrder(false);
    }
  };

  const storePhoneClean = (catalog.store.phone || '9894010000').replace(/\D/g, '').slice(-10);

  return (
    <div className="min-h-screen pb-20 sm:pb-8" style={{ backgroundColor: 'var(--color-storefront-bg)' }}>
      {/* Warm Storefront Header */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/SMS.png" alt="Sri Murugan Stores" className="h-9 w-9 rounded-xl object-cover shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base truncate">
                {catalog.store.storeName || 'Sri Murugan Stores'}
              </div>
              <div className="text-[11px] truncate hidden sm:block" style={{ color: 'var(--color-ink-muted)' }}>
                {catalog.store.operatingHours || 'Open Daily 7:00 AM – 10:00 PM'} · Live Store Stock
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle compact />
            <Link
              to="/login"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-medium hover:underline mr-2"
              style={{ color: 'var(--color-ink-muted)' }}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {t('shop.staffErp')}
            </Link>
            {customer ? (
              <>
                <Button variant="secondary" size="sm" onClick={loadMyOrders}>
                  <PackageCheck className="h-3.5 w-3.5" /> {t('shop.myOrders')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    localStorage.removeItem('smartmart_customer_token');
                    localStorage.removeItem('smartmart_customer_profile');
                    setCustomer(null);
                  }}
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </Button>
              </>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setAuthModalOpen(true)}>
                <User className="h-3.5 w-3.5" /> {t('shop.signIn')}
              </Button>
            )}
            <Button size="sm" onClick={() => setCartOpen(true)}>
              <ShoppingCart className="h-3.5 w-3.5" /> {t('shop.cart')} ({totalCartCount})
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Deep Night & Saffron Neighborhood Store Hero */}
        <div className="erp-card-dark p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
              style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-ink)' }}
            >
              <Sparkles className="h-3 w-3" /> {t('shop.badge')}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
              {t('shop.heroTitle')}
            </h1>
            <p className="text-sm text-stone-300 leading-relaxed">
              {t('shop.heroSub', { amount: formatINR(freeThreshold) })}
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3 text-xs text-stone-300">
              <a
                href={`https://wa.me/91${storePhoneClean}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold hover:underline"
                style={{ color: 'var(--color-accent)' }}
              >
                <PhoneCall className="h-3.5 w-3.5" /> WhatsApp Store Desk
              </a>
              <span>·</span>
              <span>Cash on Delivery &amp; Pay at Counter</span>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-500" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('shop.searchPlaceholder')}
                className="w-full rounded-xl border pl-10 pr-4 py-3 text-sm bg-white text-black"
                style={{ borderColor: '#2B2B33' }}
              />
            </div>
          </div>
        </div>

        {/* Category Filter Chips */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCat('')}
            className="px-4 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors"
            style={{
              backgroundColor: selectedCat === '' ? 'var(--color-ink)' : 'var(--color-surface)',
              color: selectedCat === '' ? 'var(--color-accent)' : 'var(--color-ink-muted)',
              borderColor: selectedCat === '' ? 'var(--color-ink)' : 'var(--color-border)',
            }}
          >
            {t('shop.allCategories')} ({catalog.products.length})
          </button>
          {catalog.categories.map((c) => {
            const active = String(selectedCat) === String(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(String(c.id))}
                className="px-4 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--color-ink)' : 'var(--color-surface)',
                  color: active ? 'var(--color-accent)' : 'var(--color-ink-muted)',
                  borderColor: active ? 'var(--color-ink)' : 'var(--color-border)',
                }}
              >
                {c.name && categoryName(c)}
              </button>
            );
          })}
        </div>

        {/* Product Grid using minmax(0, 1fr) */}
        {loading ? (
          <div className="grid-auto-cards">
            {[...Array(8)].map((_, i) => <div key={i} className="erp-card h-44 animate-pulse" />)}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="erp-card p-10 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
            No matching products found. Try another keyword or category.
          </div>
        ) : (
          <div
            className="grid gap-4"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))' }}
          >
            {filteredProducts.map((p) => {
              const inCartQty = cartQtyById.get(p.id) || 0;
              const savings = Math.max(0, Number(p.mrp) - Number(p.sellingPrice));
              return (
                <div
                  key={p.id}
                  className="erp-card p-4 flex flex-col justify-between gap-3 transition-transform hover:-translate-y-0.5 group"
                >
                  <div>
                    <div
                      className="relative rounded-xl overflow-hidden mb-3 border"
                      style={{ backgroundColor: 'var(--color-image-well)', borderColor: 'var(--color-border)' }}
                    >
                      <img
                        src={getProductImageUrl(p)}
                        alt={productName(p)}
                        loading="lazy"
                        className="w-full h-36 object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider truncate px-2 py-0.5 rounded-md border backdrop-blur-sm"
                          style={{
                            backgroundColor: 'rgba(255,255,255,0.9)',
                            borderColor: 'var(--color-border)',
                            color: 'var(--color-ink-muted)',
                          }}
                        >
                          {categoryName(p.category) || (lang === 'ta' ? 'மளிகை' : 'Provision')}
                        </span>
                        <Badge tone={p.inStock ? 'success' : 'danger'}>
                          {p.inStock ? (lang === 'ta' ? 'கையிருப்பு' : 'In Stock') : (lang === 'ta' ? 'இல்லை' : 'Out')}
                        </Badge>
                      </div>
                    </div>
                    <h3 className="font-semibold text-sm leading-snug">{productName(p)}</h3>
                    <p className="text-xs mt-1" style={{ color: 'var(--color-ink-muted)' }}>
                      {brandName(p.brand) || (lang === 'ta' ? 'கடை பிராண்ட்' : 'House Brand')} · GST {p.taxRate}%
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--color-border)' }}>
                    <div>
                      <div className="font-mono-num text-base font-bold" style={{ color: 'var(--color-ink)' }}>
                        {formatINR(p.sellingPrice)}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-num text-[11px] line-through" style={{ color: 'var(--color-ink-muted)' }}>
                          {formatINR(p.mrp)}
                        </span>
                        {savings > 0 && (
                          <span className="text-[10px] font-bold" style={{ color: 'var(--color-success)' }}>
                            Save {formatINR(savings)}
                          </span>
                        )}
                      </div>
                    </div>

                    {inCartQty > 0 ? (
                      <div
                        className="inline-flex items-center rounded-lg border overflow-hidden"
                        style={{ backgroundColor: 'var(--color-accent)', borderColor: '#D4A820' }}
                      >
                        <button
                          type="button"
                          onClick={() => updateQty(p.id, inCartQty - 1)}
                          className="px-2 py-1.5 hover:bg-black/10 cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="px-2 font-mono-num text-xs font-bold">{inCartQty}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(p.id, inCartQty + 1)}
                          className="px-2 py-1.5 hover:bg-black/10 cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <Button size="sm" disabled={!p.inStock} onClick={() => addToCart(p)}>
                        <Plus className="h-3.5 w-3.5" /> {p.inStock ? t('shop.addBtn') : t('shop.outOfStock')}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Mobile Floating Cart Pill */}
      {totalCartCount > 0 && (
        <div className="sm:hidden fixed bottom-3 left-4 right-4 z-30">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full rounded-xl px-4 py-3 flex items-center justify-between font-semibold text-sm shadow-lg cursor-pointer"
            style={{ backgroundColor: 'var(--color-ink)', color: '#FFFFFF' }}
          >
            <span className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" style={{ color: 'var(--color-accent)' }} />
              {totalCartCount} item(s) in cart
            </span>
            <span className="font-mono-num px-2.5 py-1 rounded-lg text-xs font-bold" style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-ink)' }}>
              View Cart · {formatINR(cartSummary.total)}
            </span>
          </button>
        </div>
      )}

      {/* Cart & Checkout Modal */}
      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title="Shopping Cart & Checkout" size="md">
        {cart.length === 0 ? (
          <p className="py-8 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>Your cart is empty.</p>
        ) : (
          <form onSubmit={handlePlaceOrder} className="space-y-4 text-sm">
            {fulfillmentType === 'DELIVERY' && (
              <div
                className="rounded-lg p-2.5 text-xs border"
                style={{
                  backgroundColor: cartSummary.remainingForFreeDelivery === 0 ? 'var(--color-success-soft)' : 'var(--color-accent-soft)',
                  borderColor: 'var(--color-border)',
                }}
              >
                {cartSummary.remainingForFreeDelivery === 0 ? (
                  <span className="font-semibold" style={{ color: 'var(--color-success)' }}>
                    Free home delivery unlocked for orders above ₹500!
                  </span>
                ) : (
                  <span>
                    Add <strong className="font-mono-num">{formatINR(cartSummary.remainingForFreeDelivery)}</strong> more for free home delivery.
                  </span>
                )}
              </div>
            )}

            <div className="divide-y border rounded-lg max-h-56 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
              {cart.map(({ product, quantity }) => (
                <div key={product.id} className="p-2.5 flex items-center justify-between gap-2.5 text-xs">
                  <img
                    src={getProductImageUrl(product)}
                    alt={productName(product)}
                    className="w-11 h-11 rounded-lg object-cover border shrink-0"
                    style={{ borderColor: 'var(--color-border)' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold truncate">{productName(product)}</div>
                    <div className="font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>{formatINR(product.sellingPrice)} each</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => updateQty(product.id, quantity - 1)} className="p-1 border rounded cursor-pointer"><Minus className="h-3 w-3" /></button>
                    <span className="w-6 text-center font-mono-num">{quantity}</span>
                    <button type="button" onClick={() => updateQty(product.id, quantity + 1)} className="p-1 border rounded cursor-pointer"><Plus className="h-3 w-3" /></button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFulfillmentType('DELIVERY')}
                className="flex items-center justify-center gap-2 rounded-lg border p-2.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: fulfillmentType === 'DELIVERY' ? 'var(--color-ink)' : 'transparent',
                  color: fulfillmentType === 'DELIVERY' ? 'var(--color-accent)' : 'var(--color-ink)',
                  borderColor: fulfillmentType === 'DELIVERY' ? 'var(--color-ink)' : 'var(--color-border)',
                }}
              >
                <Truck className="h-4 w-4" /> Home Delivery
              </button>
              <button
                type="button"
                onClick={() => setFulfillmentType('PICKUP')}
                className="flex items-center justify-center gap-2 rounded-lg border p-2.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: fulfillmentType === 'PICKUP' ? 'var(--color-ink)' : 'transparent',
                  color: fulfillmentType === 'PICKUP' ? 'var(--color-accent)' : 'var(--color-ink)',
                  borderColor: fulfillmentType === 'PICKUP' ? 'var(--color-ink)' : 'var(--color-border)',
                }}
              >
                <Store className="h-4 w-4" /> Store Pickup
              </button>
            </div>

            {fulfillmentType === 'DELIVERY' && (
              customer?.addresses?.length > 0 ? (
                <div>
                  <label className="block text-xs font-medium mb-1">Delivery Address</label>
                  <select
                    value={addressId}
                    onChange={(e) => setAddressId(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  >
                    {customer.addresses.map((a) => (
                      <option key={a.id} value={a.id}>{a.label}: {a.line1}, {a.city} - {a.pincode}</option>
                    ))}
                    <option value="">+ Enter new address</option>
                  </select>
                </div>
              ) : null
            )}

            {fulfillmentType === 'DELIVERY' && !addressId && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input required placeholder="Street / Door No." value={newAddress.line1} onChange={(e) => setNewAddress((a) => ({ ...a, line1: e.target.value }))} className="sm:col-span-2 rounded-lg border px-2.5 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
                <input required placeholder="Pincode" value={newAddress.pincode} onChange={(e) => setNewAddress((a) => ({ ...a, pincode: e.target.value }))} className="rounded-lg border px-2.5 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Payment Option</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full rounded-lg border px-3 py-2 text-xs"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="COD">Cash on Delivery</option>
                <option value="PAY_AT_STORE">Pay at Store Counter</option>
              </select>
            </div>

            <div className="erp-card-subtle p-3 space-y-1 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-mono-num">{formatINR(cartSummary.subtotal)}</span></div>
              <div className="flex justify-between"><span>GST</span><span className="font-mono-num">{formatINR(cartSummary.tax)}</span></div>
              <div className="flex justify-between"><span>Delivery Fee</span><span className="font-mono-num">{formatINR(cartSummary.fee)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1 border-t" style={{ borderColor: 'var(--color-border)' }}>
                <span>Total</span><span className="font-mono-num">{formatINR(cartSummary.total)}</span>
              </div>
            </div>

            <Button type="submit" className="w-full" loading={placingOrder}>
              {customer ? `Place Order · ${formatINR(cartSummary.total)}` : 'Sign In & Place Order'}
            </Button>
          </form>
        )}
      </Modal>

      {/* Customer Auth Modal */}
      <Modal open={authModalOpen} onClose={() => setAuthModalOpen(false)} title={authMode === 'login' ? 'Customer Sign In' : 'Customer Registration'} size="sm">
        <form onSubmit={handleAuth} className="space-y-3 text-sm">
          <div className="text-xs p-2.5 rounded-lg" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
            Demo customer: Phone <span className="font-mono-num font-semibold">9894010001</span> · Password <span className="font-mono-num font-semibold">Customer@123</span>
          </div>
          {authMode === 'register' && (
            <div>
              <label className="block text-xs font-medium mb-1">Full Name *</label>
              <input required value={authForm.fullName} onChange={(e) => setAuthForm((f) => ({ ...f, fullName: e.target.value }))} className="w-full rounded-lg border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1">Phone Number *</label>
            <input required value={authForm.phone} onChange={(e) => setAuthForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-lg border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password *</label>
            <input type="password" required value={authForm.password} onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))} className="w-full rounded-lg border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <Button type="submit" className="w-full">{authMode === 'login' ? 'Sign In' : 'Create Account'}</Button>
          <button
            type="button"
            onClick={() => setAuthMode((m) => (m === 'login' ? 'register' : 'login'))}
            className="w-full text-xs text-center hover:underline cursor-pointer font-semibold"
            style={{ color: 'var(--color-accent-text)' }}
          >
            {authMode === 'login' ? 'New customer? Register here' : 'Already registered? Sign in'}
          </button>
        </form>
      </Modal>

      {/* Customer Order Tracking Modal */}
      <Modal open={ordersOpen} onClose={() => setOrdersOpen(false)} title="My Online Orders" size="lg">
        {myOrders.length === 0 ? (
          <p className="py-6 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>No orders placed yet.</p>
        ) : (
          <div className="space-y-3 text-xs">
            {myOrders.map((o) => (
              <div key={o.id} className="border rounded-xl p-3.5 space-y-2" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-num font-bold text-sm">{o.orderNumber}</span>
                  <Badge tone={o.status === 'DELIVERED' ? 'success' : o.status === 'CANCELLED' ? 'danger' : 'info'}>{o.status}</Badge>
                </div>
                <div style={{ color: 'var(--color-ink-muted)' }}>
                  Placed: {formatDateTimeIN(o.createdAt)} · {o.fulfillmentType} · {o.paymentMethod}
                </div>
                <div className="flex justify-between font-medium pt-1 border-t" style={{ borderColor: 'var(--color-border)' }}>
                  <span>{o.items.map((i) => `${productName(i.product)} ×${Number(i.quantity)}`).join(', ')}</span>
                  <span className="font-mono-num font-bold">{formatINR(o.totalAmount)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
