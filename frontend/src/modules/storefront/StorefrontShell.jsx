import { createContext, useContext, useEffect, useState, useMemo, useRef, useCallback } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ShoppingCart } from 'lucide-react';
import { shopApi, getErrorMessage } from '../../services/shopApi';
import { useAuth } from '../../contexts/AuthContext';
import { useCustomerAuth } from '../../contexts/CustomerAuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR } from '../../utils/formatters';
import { APP_DEFAULTS, getStaffHomeRoute } from '../../config/constants';
import {
  getRemainingAttempts,
  recordFailedLoginAttempt,
  resetLoginLockout,
} from '../../utils/authLockout';
import { StorefrontHeader } from './components/StorefrontHeader';
import { CartDrawer } from './components/CartDrawer';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { AccountOrdersModal } from './components/AccountOrdersModal';
import { StorefrontFooter } from './components/StorefrontFooter';

const CART_STORAGE_KEY = 'grozify_shop_cart';
const WISHLIST_STORAGE_KEY = 'grozify_shop_wishlist';

const StorefrontContext = createContext(null);

export function useStorefront() {
  const ctx = useContext(StorefrontContext);
  if (!ctx) throw new Error('useStorefront must be used inside StorefrontShell');
  return ctx;
}

function readStoredCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((c) => c?.product?.id && c.quantity > 0) : [];
  } catch {
    return [];
  }
}

function readStoredWishlist() {
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function StorefrontShell() {
  const { user: staffUser, login: staffLogin } = useAuth();
  const {
    customer,
    login: customerLogin,
    register: customerRegister,
    logout: customerLogout,
    updateCustomer,
  } = useCustomerAuth();
  const toast = useToast();
  const { t, lang, productName } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const searchInputRef = useRef(null);
  const baseShopPath = location.pathname.startsWith('/shop') ? '/shop' : '';

  const [catalog, setCatalog] = useState({ store: {}, categories: [], products: [] });
  const [loading, setLoading] = useState(true);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [dealsOnly, setDealsOnly] = useState(false);
  const [sortBy, setSortBy] = useState('featured');

  // Cart, Wishlist & UI overlays
  const [cart, setCart] = useState(readStoredCart);
  const [wishlistIds, setWishlistIds] = useState(readStoredWishlist);
  const [cartOpen, setCartOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authAccountType, setAuthAccountType] = useState('customer');
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ fullName: '', phone: '', email: '', password: '' });
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [staffForm, setStaffForm] = useState({ email: '', password: '' });
  const [staffSubmitting, setStaffSubmitting] = useState(false);
  const [authWarningMessage, setAuthWarningMessage] = useState('');
  const [pendingProductId, setPendingProductId] = useState(null);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [myOrders, setMyOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Checkout state
  const [fulfillmentType, setFulfillmentType] = useState('DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [addressId, setAddressId] = useState('');
  const [newAddress, setNewAddress] = useState({
    label: 'Home',
    line1: '',
    city: APP_DEFAULTS.defaultCity,
    pincode: '',
  });
  const [orderNotes, setOrderNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore storage quota errors
    }
  }, [wishlistIds]);

  // Keyboard "/" shortcut to focus search
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await shopApi.get('/storefront/catalog');
      const data = res.data.data;
      setCatalog(data);

      const productById = new Map((data.products || []).map((p) => [p.id, p]));
      setCart((prev) =>
        prev
          .map((item) => {
            const fresh = productById.get(item.product.id);
            if (!fresh || !fresh.inStock) return null;
            return {
              product: fresh,
              quantity: Math.min(item.quantity, Number(fresh.availableStock || item.quantity)),
            };
          })
          .filter(Boolean)
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load store catalog'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (customer?.addresses?.length && !addressId) {
      const def = customer.addresses.find((a) => a.isDefault) || customer.addresses[0];
      setAddressId(String(def.id));
    }
  }, [customer, addressId]);

  const handleHeaderSearchChange = useCallback(
    (val) => {
      setSearch(val);
      if (val.trim() && location.pathname.includes('/product/')) {
        navigate(baseShopPath || '/');
      }
    },
    [location.pathname, navigate, baseShopPath]
  );

  const isAuthenticated = Boolean(customer || staffUser);

  const openAuthModal = useCallback(
    ({ warning = '', targetProductId = null, tab = 'customer' } = {}) => {
      setAuthWarningMessage(warning);
      setPendingProductId(targetProductId);
      setAuthAccountType(tab);
      setAuthModalOpen(true);
    },
    []
  );

  const openProductOrPromptLogin = useCallback(
    (product) => {
      if (!product?.id) return;
      if (isAuthenticated) {
        navigate(`${baseShopPath}/product/${product.id}`);
        return;
      }
      toast.warning(t('shop.loginRequiredToast'));
      openAuthModal({
        warning: t('shop.loginRequiredBody'),
        targetProductId: product.id,
        tab: 'customer',
      });
    },
    [isAuthenticated, navigate, baseShopPath, toast, t, openAuthModal]
  );

  const cartQtyById = useMemo(() => {
    const map = new Map();
    cart.forEach((c) => map.set(c.product.id, c.quantity));
    return map;
  }, [cart]);

  const addToCart = useCallback(
    (p, qtyToAdd = 1) => {
      if (!p.inStock) return;
      const amount = Math.max(1, Number(qtyToAdd) || 1);
      setLastPlacedOrder(null);
      setCart((prev) => {
        const ex = prev.find((c) => c.product.id === p.id);
        if (ex) {
          const target = ex.quantity + amount;
          if (target > p.availableStock) {
            toast.error(`Only ${p.availableStock} available right now.`);
            return prev.map((c) => (c.product.id === p.id ? { ...c, quantity: p.availableStock } : c));
          }
          return prev.map((c) => (c.product.id === p.id ? { ...c, quantity: target } : c));
        }
        return [...prev, { product: p, quantity: Math.min(amount, p.availableStock) }];
      });
      toast.success(lang === 'ta' ? `${productName(p)} கூடையில் சேர்க்கப்பட்டது` : `Added ${productName(p)}`);
    },
    [toast, lang, productName]
  );

  const updateQty = useCallback(
    (productId, qty) => {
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
    },
    [toast]
  );

  const toggleWishlist = useCallback(
    (product) => {
      const exists = wishlistIds.includes(product.id);
      setWishlistIds((prev) =>
        exists ? prev.filter((id) => id !== product.id) : [...prev, product.id]
      );
      toast.success(
        exists
          ? lang === 'ta'
            ? `${productName(product)} விருப்பப் பட்டியலிலிருந்து நீக்கப்பட்டது`
            : `Removed ${productName(product)} from wishlist`
          : lang === 'ta'
          ? `${productName(product)} விருப்பப் பட்டியலில் சேர்க்கப்பட்டது`
          : `Saved ${productName(product)} to wishlist`
      );
    },
    [wishlistIds, toast, lang, productName]
  );

  const freeThreshold = Number(catalog.store.freeDeliveryThreshold || 500);

  const cartSummary = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    let totalSavings = 0;
    cart.forEach(({ product, quantity }) => {
      const s = quantity * Number(product.sellingPrice || 0);
      const tAmount = (s * Number(product.taxRate || 0)) / 100;
      const itemSavings = Math.max(0, Number(product.mrp || 0) - Number(product.sellingPrice || 0)) * quantity;
      subtotal += s;
      tax += tAmount;
      totalSavings += itemSavings;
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
      totalSavings: Number(totalSavings.toFixed(2)),
      remainingForFreeDelivery,
      total: Number((subtotal + tax + fee).toFixed(2)),
    };
  }, [cart, fulfillmentType, catalog.store, freeThreshold]);

  const totalCartCount = cart.reduce((s, c) => s + c.quantity, 0);

  const handleAuth = async (e) => {
    e.preventDefault();
    const idTrimmed = authForm.phone.trim();
    if (idTrimmed.length < 3 || authForm.password.length < 4) {
      const next = recordFailedLoginAttempt();
      const left = getRemainingAttempts(next);
      toast.warning(
        next.locked
          ? t('login.lockedTitle')
          : t('login.attemptsRemainingWarning', { count: left })
      );
      return;
    }

    setAuthSubmitting(true);
    try {
      const isDemoRegister = APP_DEFAULTS.showDemoHint && authMode === 'register';
      const profile = isDemoRegister
        ? await customerRegister(authForm)
        : await customerLogin(idTrimmed, authForm.password);
      resetLoginLockout();
      setAuthModalOpen(false);
      setAuthWarningMessage('');
      setAuthForm({ fullName: '', phone: '', email: '', password: '' });
      toast.success(`Welcome, ${profile.fullName}`);
      if (pendingProductId) {
        const targetId = pendingProductId;
        setPendingProductId(null);
        navigate(`${baseShopPath}/product/${targetId}`);
      }
    } catch (err) {
      const next = recordFailedLoginAttempt();
      const left = getRemainingAttempts(next);
      if (next.locked) {
        setAuthModalOpen(false);
        toast.error(t('login.lockedTitle'));
      } else {
        toast.warning(`${getErrorMessage(err)} (${left} attempt(s) remaining)`);
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleStaffAuth = async (e) => {
    e.preventDefault();
    const idTrimmed = staffForm.email.trim();
    if (idTrimmed.length < 3 || staffForm.password.length < 4) {
      const next = recordFailedLoginAttempt();
      const left = getRemainingAttempts(next);
      toast.warning(
        next.locked
          ? t('login.lockedTitle')
          : t('login.attemptsRemainingWarning', { count: left })
      );
      return;
    }

    setStaffSubmitting(true);
    try {
      const profile = await staffLogin(idTrimmed, staffForm.password);
      resetLoginLockout();
      setAuthModalOpen(false);
      setAuthWarningMessage('');
      setStaffForm({ email: '', password: '' });
      toast.success(`Welcome, ${profile.fullName} (${profile.roleDisplayName})`);
      if (pendingProductId) {
        const targetId = pendingProductId;
        setPendingProductId(null);
        navigate(`${baseShopPath}/product/${targetId}`);
      } else {
        navigate(getStaffHomeRoute(profile));
      }
    } catch (err) {
      const next = recordFailedLoginAttempt();
      const left = getRemainingAttempts(next);
      if (next.locked) {
        setAuthModalOpen(false);
        toast.error(t('login.lockedTitle'));
      } else {
        toast.warning(
          `${getErrorMessage(err, 'Invalid staff or owner credentials')} (${left} attempt(s) remaining)`
        );
      }
    } finally {
      setStaffSubmitting(false);
    }
  };

  const handleSignOut = () => {
    customerLogout();
    setMyOrders([]);
    setAddressId('');
    toast.info(lang === 'ta' ? 'வெளியேறிவிட்டீர்கள்' : 'Signed out');
  };

  const loadMyOrders = async () => {
    if (!customer) {
      setAuthModalOpen(true);
      return;
    }
    setOrdersOpen(true);
    setLoadingOrders(true);
    try {
      const res = await shopApi.get('/storefront/orders');
      setMyOrders(res.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoadingOrders(false);
    }
  };

  const handleSaveAddress = async (addrPayload) => {
    try {
      const res = await shopApi.post('/storefront/addresses', {
        ...addrPayload,
        state: APP_DEFAULTS.defaultState,
        isDefault: true,
      });
      const saved = res.data.data;
      updateCustomer((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          addresses: [saved, ...(prev.addresses || []).map((a) => ({ ...a, isDefault: false }))],
        };
      });
      setAddressId(String(saved.id));
      toast.success(lang === 'ta' ? 'முகவரி சேமிக்கப்பட்டது' : 'Address saved');
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const handleReorder = (order) => {
    const productById = new Map(catalog.products.map((p) => [p.id, p]));
    let addedCount = 0;
    const nextItems = [];
    (order.items || []).forEach((it) => {
      const prod = productById.get(it.productId || it.product?.id);
      if (prod && prod.inStock) {
        const qty = Math.min(Number(it.quantity), Number(prod.availableStock));
        if (qty > 0) {
          nextItems.push({ product: prod, quantity: qty });
          addedCount += 1;
        }
      }
    });

    if (addedCount === 0) {
      toast.error(
        lang === 'ta'
          ? 'இந்த ஆர்டரில் உள்ள பொருட்கள் இப்போது கையிருப்பில் இல்லை.'
          : 'None of the items from this order are currently in stock.'
      );
      return;
    }

    setCart((prev) => {
      const merged = new Map(prev.map((c) => [c.product.id, { ...c }]));
      nextItems.forEach(({ product, quantity }) => {
        const ex = merged.get(product.id);
        const targetQty = ex ? Math.min(ex.quantity + quantity, product.availableStock) : quantity;
        merged.set(product.id, { product, quantity: targetQty });
      });
      return Array.from(merged.values());
    });
    setLastPlacedOrder(null);
    setOrdersOpen(false);
    setCartOpen(true);
    toast.success(lang === 'ta' ? `${addedCount} பொருட்கள் கூடையில் சேர்க்கப்பட்டன` : `Added ${addedCount} item(s) to cart`);
  };

  const finalizePlacedOrder = (createdOrder) => {
    setCart([]);
    setOrderNotes('');
    setLastPlacedOrder(createdOrder);
    loadCatalog();
  };

  const handlePlaceOrder = async (deferFinalize = false) => {
    if (!customer) {
      setAuthModalOpen(true);
      toast.info('Please sign in or register to complete your order.');
      throw new Error('AUTH_REQUIRED');
    }
    setPlacingOrder(true);
    try {
      const payload = {
        fulfillmentType,
        paymentMethod,
        addressId: fulfillmentType === 'DELIVERY' && addressId ? Number(addressId) : null,
        newAddress:
          fulfillmentType === 'DELIVERY' && !addressId
            ? {
                label: newAddress.label || 'Home',
                line1: newAddress.line1,
                city: newAddress.city,
                pincode: newAddress.pincode,
                state: APP_DEFAULTS.defaultState,
              }
            : null,
        notes: orderNotes.trim() || null,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
      };
      const res = await shopApi.post('/storefront/orders', payload);
      const createdOrder = res.data.data;
      if (createdOrder?.savedAddress) {
        updateCustomer((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            addresses: [createdOrder.savedAddress, ...(prev.addresses || [])],
          };
        });
        setAddressId(String(createdOrder.savedAddress.id));
      }
      toast.success(
        lang === 'ta'
          ? `ஆர்டர் ${createdOrder.orderNumber} பதிவு செய்யப்பட்டது!`
          : `Order ${createdOrder.orderNumber} placed!`
      );
      if (!deferFinalize) {
        finalizePlacedOrder(createdOrder);
      }
      return createdOrder;
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    } finally {
      setPlacingOrder(false);
    }
  };

  const storePhoneClean = (catalog.store.phone || '9894010000').replace(/\D/g, '').slice(-10);

  const value = {
    catalog,
    loading,
    loadCatalog,
    search,
    setSearch,
    selectedCat,
    setSelectedCat,
    inStockOnly,
    setInStockOnly,
    dealsOnly,
    setDealsOnly,
    sortBy,
    setSortBy,
    customer,
    staffUser,
    isAuthenticated,
    baseShopPath,
    cart,
    cartQtyById,
    cartSummary,
    totalCartCount,
    freeThreshold,
    storePhoneClean,
    wishlistIds,
    toggleWishlist,
    addToCart,
    updateQty,
    setCartOpen,
    loadMyOrders,
    openAuthModal,
    openProductOrPromptLogin,
    setAuthModalOpen,
  };

  return (
    <StorefrontContext.Provider value={value}>
      <div className="min-h-screen flex flex-col pb-20 sm:pb-0" style={{ backgroundColor: 'var(--color-storefront-bg)' }}>
        <StorefrontHeader
          store={catalog.store}
          baseShopPath={baseShopPath}
          freeThreshold={freeThreshold}
          storePhoneClean={storePhoneClean}
          search={search}
          onSearchChange={handleHeaderSearchChange}
          searchInputRef={searchInputRef}
          customer={customer}
          staffUser={staffUser}
          onOpenAuth={() => openAuthModal({ tab: 'customer' })}
          onOpenStaffAuth={() =>
            staffUser ? navigate(getStaffHomeRoute(staffUser)) : openAuthModal({ tab: 'staff' })
          }
          onOpenOrders={loadMyOrders}
          onSignOut={handleSignOut}
          totalCartCount={totalCartCount}
          cartSubtotal={cartSummary.subtotal}
          onOpenCart={() => setCartOpen(true)}
        />

        <div className="flex-1 flex flex-col">
          <Outlet />
        </div>

        <StorefrontFooter
          store={catalog.store}
          freeThreshold={freeThreshold}
          storePhoneClean={storePhoneClean}
          onOpenOrders={loadMyOrders}
          onOpenCart={() => setCartOpen(true)}
        />

        {/* Mobile Floating Cart Bar */}
        {totalCartCount > 0 && (
          <div className="sm:hidden fixed bottom-3 left-4 right-4 z-30">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="w-full rounded-xl px-4 py-3 flex items-center justify-between font-semibold text-sm shadow-lg cursor-pointer"
              style={{
                backgroundColor: 'var(--color-charcoal)',
                color: 'var(--color-charcoal-ink)',
                border: '1px solid var(--color-charcoal-border)',
              }}
            >
              <span className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4" style={{ color: 'var(--color-accent)' }} />
                {totalCartCount} {lang === 'ta' ? 'பொருள்' : 'item(s)'}
              </span>
              <span
                className="font-mono-num px-2.5 py-1 rounded-lg text-xs font-bold"
                style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-accent-ink)' }}
              >
                {t('shop.cart')} · {formatINR(cartSummary.total)}
              </span>
            </button>
          </div>
        )}

        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          cart={cart}
          cartSummary={cartSummary}
          freeThreshold={freeThreshold}
          onUpdateQty={updateQty}
          onClearCart={() => setCart([])}
          fulfillmentType={fulfillmentType}
          onFulfillmentChange={setFulfillmentType}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={setPaymentMethod}
          customer={customer}
          addressId={addressId}
          onAddressIdChange={setAddressId}
          newAddress={newAddress}
          onNewAddressChange={setNewAddress}
          orderNotes={orderNotes}
          onOrderNotesChange={setOrderNotes}
          placingOrder={placingOrder}
          onPlaceOrder={handlePlaceOrder}
          onFinalizePlacedOrder={finalizePlacedOrder}
          onRequireAuth={() => setAuthModalOpen(true)}
          lastPlacedOrder={lastPlacedOrder}
          onClearPlacedOrder={() => setLastPlacedOrder(null)}
          onTrackOrder={loadMyOrders}
        />

        <CustomerAuthModal
          open={authModalOpen}
          onClose={() => {
            setAuthModalOpen(false);
            setAuthWarningMessage('');
          }}
          accountType={authAccountType}
          onAccountTypeChange={setAuthAccountType}
          authMode={authMode}
          onAuthModeChange={setAuthMode}
          authForm={authForm}
          onAuthFormChange={setAuthForm}
          onSubmit={handleAuth}
          submitting={authSubmitting}
          staffForm={staffForm}
          onStaffFormChange={setStaffForm}
          onStaffSubmit={handleStaffAuth}
          staffSubmitting={staffSubmitting}
          warningMessage={authWarningMessage}
        />

        <AccountOrdersModal
          open={ordersOpen}
          onClose={() => setOrdersOpen(false)}
          customer={customer}
          orders={myOrders}
          loadingOrders={loadingOrders}
          onRefreshOrders={loadMyOrders}
          onReorder={handleReorder}
          onSaveAddress={handleSaveAddress}
        />
      </div>
    </StorefrontContext.Provider>
  );
}
