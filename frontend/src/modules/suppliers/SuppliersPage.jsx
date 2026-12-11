import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  AlertTriangle,
  Eye,
  IndianRupee,
  Edit2,
  Package,
  Truck,
  ClipboardList,
  CheckCircle2,
  Clock,
  ArrowRight,
  FileDown,
  Trash2,
  Sparkles,
  GripVertical,
  Search,
  History,
  Kanban,
  Users,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateIN } from '../../utils/formatters';
import { downloadPurchaseOrderPdf } from '../../utils/exportUtils';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

const TRACKING_COLUMNS = [
  {
    key: 'TO_ORDER',
    title: 'To Order',
    subtitle: 'Products that need to be ordered from the supplier',
    tone: 'neutral',
    accentBorder: 'var(--color-border-strong)',
    headerBg: 'var(--color-surface-subtle)',
    icon: ClipboardList,
    nextStatus: 'DELIVERY_IN_PROGRESS',
    nextLabel: 'Place Order',
  },
  {
    key: 'DELIVERY_IN_PROGRESS',
    title: 'Delivery in Progress',
    subtitle: 'Orders placed and waiting for supplier delivery',
    tone: 'warning',
    accentBorder: 'var(--color-warning-soft)',
    headerBg: 'var(--color-warning-soft)',
    icon: Truck,
    nextStatus: 'RECEIVED',
    nextLabel: 'Mark Received',
  },
  {
    key: 'RECEIVED',
    title: 'Received',
    subtitle: 'Products delivered by supplier, awaiting check',
    tone: 'info',
    accentBorder: 'var(--color-info-soft)',
    headerBg: 'var(--color-info-soft)',
    icon: Package,
    nextStatus: 'VERIFIED',
    nextLabel: 'Verify Order',
  },
  {
    key: 'VERIFIED',
    title: 'Verified',
    subtitle: 'Checked and confirmed by the shopkeeper',
    tone: 'success',
    accentBorder: 'var(--color-success-soft)',
    headerBg: 'var(--color-success-soft)',
    icon: CheckCircle2,
    nextStatus: null,
    nextLabel: null,
  },
];

const TRACKING_META = Object.fromEntries(TRACKING_COLUMNS.map((c) => [c.key, c]));

function getTrackingStatus(po) {
  if (po.trackingStatus && TRACKING_META[po.trackingStatus]) return po.trackingStatus;
  if (po.status === 'RECEIVED') return 'VERIFIED';
  if (po.status === 'APPROVED' || po.status === 'PARTIAL') return 'DELIVERY_IN_PROGRESS';
  return 'TO_ORDER';
}

export function SuppliersPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const { t, productName, unitCode } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    ['board', 'suppliers', 'history'].includes(initialTab) ? initialTab : 'board'
  );

  const [suppliers, setSuppliers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [boardSupplierId, setBoardSupplierId] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('');
  const [draggedOrderId, setDraggedOrderId] = useState(null);
  const [dropTargetCol, setDropTargetCol] = useState(null);

  // Supplier Add/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    businessName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: 'Tamil Nadu',
    gstin: '',
    paymentTermsDays: 30,
    productIds: [],
  });
  const [productPickerSearch, setProductPickerSearch] = useState('');

  // Supplier Detail Modal
  const [detail, setDetail] = useState(null);
  const [detailTab, setDetailTab] = useState('products'); // products | orders | ledger
  const [linkProductId, setLinkProductId] = useState('');

  // Low Stock Products Modal
  const [lowStockModalOpen, setLowStockModalOpen] = useState(false);

  // Supplier Payment Modal
  const [payModal, setPayModal] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'BANK_TRANSFER', reference: '', notes: '' });

  // Place Stock Order Modal
  const [orderModalOpen, setOrderModalOpen] = useState(searchParams.get('newOrder') === '1');
  const [showAllProductsInOrder, setShowAllProductsInOrder] = useState(false);
  const [orderForm, setOrderForm] = useState({
    supplierId: '',
    trackingStatus: 'TO_ORDER',
    expectedDate: '',
    notes: '',
    items: [{ productId: '', orderedQty: 10, unitCost: 0, taxRate: 5 }],
  });

  // Order Detail Modal
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [movingOrderId, setMovingOrderId] = useState(null);
  const [saving, setSaving] = useState(false);

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    setSearchParams(nextTab === 'board' ? {} : { tab: nextTab });
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [supRes, poRes, prodRes] = await Promise.all([
        api.get('/suppliers'),
        api.get('/purchases?limit=200'),
        api.get('/products?limit=250&isActive=true'),
      ]);
      setSuppliers(supRes.data.data || []);
      setOrders(poRes.data.data || []);
      setProducts(prodRes.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (searchParams.get('newOrder') === '1' && suppliers.length > 0 && products.length > 0) {
      openPlaceOrderModal();
    }
  }, [searchParams, suppliers.length, products.length]);

  const openDetails = async (id, initialSubTab = 'products') => {
    try {
      const res = await api.get(`/suppliers/${id}`);
      setDetail(res.data.data);
      setDetailTab(initialSubTab);
      setLinkProductId('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const openCreateSupplier = () => {
    setEditing(null);
    setProductPickerSearch('');
    setForm({
      businessName: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      city: '',
      state: 'Tamil Nadu',
      gstin: '',
      paymentTermsDays: 30,
      productIds: [],
    });
    setFormOpen(true);
  };

  const openEditSupplier = (r) => {
    setEditing(r);
    setProductPickerSearch('');
    setForm({
      businessName: r.businessName,
      contactPerson: r.contactPerson || '',
      phone: r.phone,
      email: r.email || '',
      address: r.address || '',
      city: r.city || '',
      state: r.state || 'Tamil Nadu',
      gstin: r.gstin || '',
      paymentTermsDays: r.paymentTermsDays,
      productIds: (r.suppliedProducts || []).map((sp) => sp.productId),
    });
    setFormOpen(true);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/suppliers/${editing.id}`, form);
        toast.success('Supplier and supplied products updated');
      } else {
        await api.post('/suppliers', form);
        toast.success('Supplier created');
      }
      setFormOpen(false);
      await loadAll();
      if (detail?.id === editing?.id) openDetails(editing.id, detailTab);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLinkProduct = async () => {
    if (!detail || !linkProductId) return;
    try {
      await api.post(`/suppliers/${detail.id}/products`, { productId: Number(linkProductId), isPreferred: true });
      toast.success('Product assigned to supplier');
      setLinkProductId('');
      await Promise.all([loadAll(), openDetails(detail.id, 'products')]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleUnlinkProduct = async (productId) => {
    if (!detail) return;
    try {
      await api.delete(`/suppliers/${detail.id}/products/${productId}`);
      toast.success('Product removed from supplier');
      await Promise.all([loadAll(), openDetails(detail.id, 'products')]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/suppliers/payments', {
        supplierId: payModal.id,
        amount: Number(payForm.amount),
        method: payForm.method,
        reference: payForm.reference || null,
        notes: payForm.notes || null,
      });
      toast.success('Supplier payment recorded');
      setPayModal(null);
      await loadAll();
      if (detail?.id === payModal.id) openDetails(payModal.id, 'ledger');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const openPlaceOrderModal = (presetSupplierId = '', presetItems = null) => {
    const supId = presetSupplierId ? String(presetSupplierId) : String(suppliers[0]?.id || '');
    const sup = suppliers.find((s) => String(s.id) === supId);
    const supProdIds = new Set((sup?.suppliedProducts || []).map((sp) => sp.productId));
    const defaultProd =
      products.find((p) => supProdIds.has(p.id)) || products[0] || null;

    setShowAllProductsInOrder(supProdIds.size === 0);
    setOrderForm({
      supplierId: supId,
      trackingStatus: 'TO_ORDER',
      expectedDate: '',
      notes: '',
      items:
        presetItems && presetItems.length > 0
          ? presetItems
          : defaultProd
          ? [
              {
                productId: String(defaultProd.id),
                orderedQty: Math.max(10, Number(defaultProd.minStockLevel || 10)),
                unitCost: Number(defaultProd.purchasePrice || 0),
                taxRate: Number(defaultProd.taxRate || 0),
              },
            ]
          : [{ productId: '', orderedQty: 10, unitCost: 0, taxRate: 5 }],
    });
    setOrderModalOpen(true);
  };

  const handleOrderSupplierChange = (supId) => {
    const sup = suppliers.find((s) => String(s.id) === String(supId));
    const supProdIds = new Set((sup?.suppliedProducts || []).map((sp) => sp.productId));
    setShowAllProductsInOrder(supProdIds.size === 0);
    const firstSupProd = products.find((p) => supProdIds.has(p.id));
    setOrderForm((f) => ({
      ...f,
      supplierId: supId,
      items: firstSupProd
        ? [
            {
              productId: String(firstSupProd.id),
              orderedQty: Math.max(10, Number(firstSupProd.minStockLevel || 10)),
              unitCost: Number(firstSupProd.purchasePrice || 0),
              taxRate: Number(firstSupProd.taxRate || 0),
            },
          ]
        : f.items,
    }));
  };

  const autofillLowStockForSupplier = () => {
    const sup = suppliers.find((s) => String(s.id) === String(orderForm.supplierId));
    const supProdIds = new Set((sup?.suppliedProducts || []).map((sp) => sp.productId));
    const lowItems = products.filter((p) => supProdIds.has(p.id) && p.isLowStock);
    if (lowItems.length === 0) {
      toast.info('No low-stock products found for this supplier.');
      return;
    }
    setOrderForm((f) => ({
      ...f,
      items: lowItems.map((p) => ({
        productId: String(p.id),
        orderedQty: Math.max(10, Number(p.minStockLevel || 10) * 2 - Number(p.availableStock || 0)),
        unitCost: Number(p.purchasePrice || 0),
        taxRate: Number(p.taxRate || 0),
      })),
    }));
    toast.success(`Loaded ${lowItems.length} low-stock product(s)`);
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!orderForm.supplierId) {
      toast.error('Select a supplier');
      return;
    }
    const validItems = orderForm.items.filter((it) => it.productId && Number(it.orderedQty) > 0);
    if (validItems.length === 0) {
      toast.error('Add at least one product to order');
      return;
    }
    setSaving(true);
    try {
      await api.post('/purchases', {
        supplierId: Number(orderForm.supplierId),
        trackingStatus: orderForm.trackingStatus,
        expectedDate: orderForm.expectedDate || null,
        notes: orderForm.notes || null,
        items: validItems.map((it) => ({
          productId: Number(it.productId),
          orderedQty: Number(it.orderedQty),
          unitCost: Number(it.unitCost),
          taxRate: Number(it.taxRate),
        })),
      });
      toast.success(`Stock order created in "${TRACKING_META[orderForm.trackingStatus]?.title}"`);
      setOrderModalOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const moveOrderStatus = async (order, nextTrackingStatus, receiveToStock = false) => {
    const current = getTrackingStatus(order);
    if (current === nextTrackingStatus && !receiveToStock) return;
    setMovingOrderId(order.id);
    try {
      const res = await api.patch(`/purchases/${order.id}/tracking`, {
        trackingStatus: nextTrackingStatus,
        receiveToStock,
      });
      const updated = res.data.data;
      setOrders((prev) => prev.map((o) => (o.id === order.id ? updated : o)));
      if (selectedOrder?.id === order.id) setSelectedOrder(updated);
      const label = TRACKING_META[nextTrackingStatus]?.title || nextTrackingStatus;
      toast.success(
        receiveToStock
          ? `${order.poNumber} moved to ${label} & stock added to inventory`
          : `${order.poNumber} moved to ${label}`
      );
      if (receiveToStock) loadAll();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setMovingOrderId(null);
    }
  };

  const downloadPoPdf = async (po) => {
    try {
      await downloadPurchaseOrderPdf(po.id, po.poNumber);
    } catch {
      toast.error('Failed to download order PDF');
    }
  };

  // Filtered datasets
  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'CANCELLED'),
    [orders]
  );

  const filteredBoardOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeOrders.filter((o) => {
      if (boardSupplierId && String(o.supplierId) !== String(boardSupplierId)) return false;
      if (!q) return true;
      return (
        o.poNumber.toLowerCase().includes(q) ||
        (o.supplier?.businessName || '').toLowerCase().includes(q) ||
        (o.items || []).some((it) => (it.product?.name || '').toLowerCase().includes(q))
      );
    });
  }, [activeOrders, boardSupplierId, search]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.businessName.toLowerCase().includes(q) ||
        s.supplierCode.toLowerCase().includes(q) ||
        (s.phone || '').includes(q) ||
        (s.contactPerson || '').toLowerCase().includes(q) ||
        (s.suppliedProducts || []).some((sp) => sp.name.toLowerCase().includes(q))
    );
  }, [suppliers, search]);

  const filteredHistoryOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (boardSupplierId && String(o.supplierId) !== String(boardSupplierId)) return false;
      if (historyStatusFilter && getTrackingStatus(o) !== historyStatusFilter) return false;
      if (!q) return true;
      return (
        o.poNumber.toLowerCase().includes(q) ||
        (o.supplier?.businessName || '').toLowerCase().includes(q) ||
        (o.items || []).some((it) => (it.product?.name || '').toLowerCase().includes(q))
      );
    });
  }, [orders, boardSupplierId, historyStatusFilter, search]);

  const pipelineCounts = useMemo(() => {
    const counts = { TO_ORDER: 0, DELIVERY_IN_PROGRESS: 0, RECEIVED: 0, VERIFIED: 0 };
    activeOrders.forEach((o) => {
      const st = getTrackingStatus(o);
      counts[st] = (counts[st] || 0) + 1;
    });
    return counts;
  }, [activeOrders]);

  const totalPayables = useMemo(
    () => suppliers.reduce((sum, s) => sum + Number(s.outstandingAmount || 0), 0),
    [suppliers]
  );

  const selectedOrderSupplier = useMemo(
    () => suppliers.find((s) => String(s.id) === String(orderForm.supplierId)) || null,
    [suppliers, orderForm.supplierId]
  );

  const availableOrderProducts = useMemo(() => {
    if (showAllProductsInOrder || !selectedOrderSupplier?.suppliedProducts?.length) {
      return products;
    }
    const ids = new Set(selectedOrderSupplier.suppliedProducts.map((sp) => sp.productId));
    return products.filter((p) => ids.has(p.id));
  }, [products, selectedOrderSupplier, showAllProductsInOrder]);

  const lowStockProducts = useMemo(() => products.filter((p) => p.isLowStock), [products]);

  const supplierColumns = [
    {
      key: 'businessName',
      label: 'Supplier',
      render: (r) => (
        <div>
          <div className="font-semibold">{r.businessName}</div>
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {r.supplierCode} · {r.city || 'Local'} {r.gstin ? `· ${r.gstin}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'phone',
      label: 'Contact',
      render: (r) => (
        <div className="text-xs">
          <div className="font-medium">{r.contactPerson || '—'}</div>
          <div className="font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>{r.phone}</div>
        </div>
      ),
    },
    {
      key: 'suppliedProducts',
      label: 'Products Supplied',
      render: (r) => {
        const list = r.suppliedProducts || [];
        if (list.length === 0) {
          return <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>No products assigned</span>;
        }
        return (
          <div className="flex flex-wrap items-center gap-1 max-w-xs">
            <Badge tone="accent">{list.length} items</Badge>
            {list.slice(0, 2).map((sp) => (
              <span
                key={sp.productId}
                className="text-[11px] px-1.5 py-0.5 rounded border truncate max-w-[130px]"
                style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}
                title={productName(sp)}
              >
                {productName(sp)}
              </span>
            ))}
            {list.length > 2 && (
              <button
                type="button"
                onClick={() => openDetails(r.id, 'products')}
                className="text-[11px] font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--color-accent-text)' }}
              >
                +{list.length - 2} more
              </button>
            )}
          </div>
        );
      },
    },
    {
      key: 'activeOrdersCount',
      label: 'Open Orders',
      align: 'center',
      render: (r) => (
        <Badge tone={r.activeOrdersCount > 0 ? 'info' : 'neutral'}>
          {r.activeOrdersCount || 0} active
        </Badge>
      ),
    },
    {
      key: 'outstandingAmount',
      label: 'Payable',
      align: 'right',
      render: (r) => (
        <Badge tone={r.outstandingAmount > 0 ? 'warning' : 'success'}>
          {formatINR(r.outstandingAmount)}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <Button variant="secondary" size="sm" onClick={() => openDetails(r.id, 'products')} title="Products, Orders & Ledger">
            <Eye className="h-3.5 w-3.5" /> View
          </Button>
          {hasPermission('purchases.write') && (
            <Button size="sm" onClick={() => openPlaceOrderModal(r.id)} title="Place Stock Order">
              <Plus className="h-3.5 w-3.5" /> Order
            </Button>
          )}
          {hasPermission('suppliers.write') && (
            <>
              <Button variant="ghost" size="sm" onClick={() => openEditSupplier(r)} title="Edit Supplier">
                <Edit2 className="h-3.5 w-3.5" />
              </Button>
              {r.outstandingAmount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setPayModal(r);
                    setPayForm({ amount: String(r.outstandingAmount), method: 'BANK_TRANSFER', reference: '', notes: '' });
                  }}
                >
                  <IndianRupee className="h-3 w-3" /> Pay
                </Button>
              )}
            </>
          )}
        </div>
      ),
    },
  ];

  const historyColumns = [
    {
      key: 'poNumber',
      label: 'Order #',
      mono: true,
      render: (r) => (
        <div>
          <div className="font-semibold">{r.poNumber}</div>
          <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{formatDateIN(r.orderDate)}</div>
        </div>
      ),
    },
    {
      key: 'supplier',
      label: 'Supplier',
      render: (r) => (
        <div>
          <div className="font-medium">{r.supplier?.businessName}</div>
          <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{r.supplier?.phone}</div>
        </div>
      ),
    },
    {
      key: 'items',
      label: 'Products Ordered',
      render: (r) => (
        <div className="text-xs max-w-xs space-y-0.5">
          {(r.items || []).slice(0, 2).map((it) => (
            <div key={it.id} className="truncate">
              <span className="font-medium">{it.product?.name}</span>{' '}
              <span className="font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
                × {Number(it.orderedQty)}
              </span>
            </div>
          ))}
          {(r.items || []).length > 2 && (
            <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
              +{r.items.length - 2} more product(s)
            </div>
          )}
        </div>
      ),
    },
    { key: 'totalAmount', label: 'Amount', align: 'right', mono: true, render: (r) => formatINR(r.totalAmount) },
    {
      key: 'trackingStatus',
      label: 'Order Stage',
      render: (r) => {
        if (r.status === 'CANCELLED') return <Badge tone="danger">Cancelled</Badge>;
        const st = getTrackingStatus(r);
        const meta = TRACKING_META[st];
        return <Badge tone={meta.tone}>{meta.title}</Badge>;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <Button variant="secondary" size="sm" onClick={() => setSelectedOrder(r)}>
            <Eye className="h-3.5 w-3.5" /> Details
          </Button>
          <Button variant="ghost" size="sm" onClick={() => downloadPoPdf(r)} title="Download Order PDF">
            <FileDown className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const orderPreviewTotals = useMemo(() => {
    let sub = 0;
    let tax = 0;
    orderForm.items.forEach((it) => {
      const lineSub = Number(it.orderedQty || 0) * Number(it.unitCost || 0);
      const lineTax = (lineSub * Number(it.taxRate || 0)) / 100;
      sub += lineSub;
      tax += lineTax;
    });
    return { subtotal: sub, tax, total: sub + tax };
  }, [orderForm.items]);

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: t('nav.groups.catalog') }, { label: t('nav.suppliers') }]}
        title={t('suppliers.title')}
        subtitle={t('suppliers.subtitle')}
        actions={
          <>
            {hasPermission('suppliers.write') && (
              <Button variant="secondary" size="sm" onClick={openCreateSupplier}>
                <Plus className="h-3.5 w-3.5" /> {t('suppliers.addSupplier')}
              </Button>
            )}
            <Button variant="danger" size="sm" onClick={() => setLowStockModalOpen(true)}>
              <AlertTriangle className="h-3.5 w-3.5" /> {t('suppliers.showLowStock')}
            </Button>
            {hasPermission('purchases.write') && (
              <Button size="sm" onClick={() => openPlaceOrderModal()}>
                <ClipboardList className="h-3.5 w-3.5" /> {t('suppliers.placeStockOrder')}
              </Button>
            )}
          </>
        }
      />

      {/* Pipeline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--color-ink-muted)' }}>{t('suppliers.suppliersCount')}</div>
          <div className="font-mono-num text-xl font-bold mt-1">{suppliers.length}</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
            {t('suppliers.payableLabel')}: {formatINR(totalPayables)}
          </div>
        </div>
        {TRACKING_COLUMNS.map((col) => {
          const Icon = col.icon;
          const stageLabel = t(`suppliers.stages.${col.key}`);
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => switchTab('board')}
              className="erp-card p-3.5 text-left hover:-translate-y-0.5 transition-transform cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                  {stageLabel}
                </span>
                <Icon className="h-3.5 w-3.5" style={{ color: 'var(--color-ink-muted)' }} />
              </div>
              <div className="font-mono-num text-xl font-bold mt-1">{pipelineCounts[col.key] || 0}</div>
              <div className="mt-1">
                <Badge tone={col.tone}>{stageLabel}</Badge>
              </div>
            </button>
          );
        })}
      </div>

      {/* Workspace Tabs + Shared Filter Bar */}
      <div className="erp-card p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="inline-flex p-1 rounded-xl border gap-1 self-start flex-wrap"
          style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
          role="tablist"
        >
          {[
            { id: 'board', label: t('suppliers.tabs.board'), icon: Kanban },
            { id: 'suppliers', label: t('suppliers.tabs.suppliers'), icon: Users },
            { id: 'history', label: t('suppliers.tabs.history'), icon: History },
          ].map((tb) => {
            const Icon = tb.icon;
            const active = activeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(tb.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--color-active-bg)' : 'transparent',
                  color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {tb.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--color-ink-muted)' }} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={activeTab === 'suppliers' ? t('suppliers.searchSuppliers') : t('suppliers.searchOrders')}
              className="w-full rounded-md border pl-8 pr-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          {activeTab !== 'suppliers' && (
            <select
              value={boardSupplierId}
              onChange={(e) => setBoardSupplierId(e.target.value)}
              className="rounded-md border px-2.5 py-1.5 text-xs"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="">{t('suppliers.allSuppliers')}</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.businessName}</option>
              ))}
            </select>
          )}
          {activeTab === 'history' && (
            <select
              value={historyStatusFilter}
              onChange={(e) => setHistoryStatusFilter(e.target.value)}
              className="rounded-md border px-2.5 py-1.5 text-xs"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="">{t('suppliers.allTrackingStages')}</option>
              {TRACKING_COLUMNS.map((c) => (
                <option key={c.key} value={c.key}>{t(`suppliers.stages.${c.key}`)}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* TAB 1: JIRA-LIKE 4-STATUS ORDER TRACKING BOARD */}
      {activeTab === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {TRACKING_COLUMNS.map((col) => {
            const Icon = col.icon;
            const colOrders = filteredBoardOrders.filter((o) => getTrackingStatus(o) === col.key);
            const colTotal = colOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
            const isDropActive = dropTargetCol === col.key;

            return (
              <div
                key={col.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dropTargetCol !== col.key) setDropTargetCol(col.key);
                }}
                onDragLeave={() => setDropTargetCol((cur) => (cur === col.key ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropTargetCol(null);
                  const oid = Number(e.dataTransfer.getData('text/plain') || draggedOrderId);
                  const order = orders.find((o) => o.id === oid);
                  setDraggedOrderId(null);
                  if (order && hasPermission('purchases.write')) {
                    moveOrderStatus(order, col.key, false);
                  }
                }}
                className="rounded-xl border flex flex-col min-h-[420px] transition-colors"
                style={{
                  backgroundColor: isDropActive ? 'var(--color-accent-soft)' : 'var(--color-surface-subtle)',
                  borderColor: isDropActive ? 'var(--color-accent)' : col.accentBorder,
                }}
              >
                {/* Column Header */}
                <div
                  className="p-3.5 border-b rounded-t-xl"
                  style={{ backgroundColor: col.headerBg, borderColor: col.accentBorder }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                      <Icon className="h-4 w-4" />
                      <span>{t(`suppliers.stages.${col.key}`)}</span>
                    </div>
                    <Badge tone={col.tone}>{colOrders.length}</Badge>
                  </div>
                  <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--color-ink-muted)' }}>
                    {t(`suppliers.stages.${col.key}_DESC`)}
                  </p>
                  <div className="mt-1.5 font-mono-num text-[11px] font-semibold" style={{ color: 'var(--color-ink)' }}>
                    {t('suppliers.valueLabel')}: {formatINR(colTotal)}
                  </div>
                </div>

                {/* Column Cards */}
                <div className="p-2.5 space-y-2.5 flex-1">
                  {loading ? (
                    <div className="erp-card h-28 animate-pulse" />
                  ) : colOrders.length === 0 ? (
                    <div
                      className="rounded-lg border border-dashed p-5 text-center text-xs"
                      style={{ borderColor: 'var(--color-border-strong)', color: 'var(--color-ink-muted)' }}
                    >
                      No orders in &ldquo;{col.title}&rdquo;.
                      {col.key === 'TO_ORDER' && hasPermission('purchases.write') && (
                        <div className="mt-2">
                          <Button size="sm" variant="secondary" onClick={() => openPlaceOrderModal()}>
                            <Plus className="h-3 w-3" /> New Order
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    colOrders.map((order) => {
                      const canEdit = hasPermission('purchases.write');
                      const isMoving = movingOrderId === order.id;
                      const hasUnreceived = (order.items || []).some(
                        (it) => Number(it.orderedQty) > Number(it.receivedQty || 0)
                      );

                      return (
                        <div
                          key={order.id}
                          draggable={canEdit}
                          onDragStart={(e) => {
                            setDraggedOrderId(order.id);
                            e.dataTransfer.setData('text/plain', String(order.id));
                          }}
                          onDragEnd={() => {
                            setDraggedOrderId(null);
                            setDropTargetCol(null);
                          }}
                          className="erp-card p-3 space-y-2.5 hover:border-[var(--color-border-strong)] transition-all"
                        >
                          {/* Card Top Row */}
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              className="text-left min-w-0 cursor-pointer group"
                            >
                              <div className="flex items-center gap-1.5">
                                {canEdit && <GripVertical className="h-3.5 w-3.5 shrink-0 opacity-40" />}
                                <span className="font-mono-num text-xs font-bold group-hover:underline">
                                  {order.poNumber}
                                </span>
                              </div>
                              <div className="text-xs font-semibold truncate mt-0.5">
                                {order.supplier?.businessName || 'Supplier'}
                              </div>
                            </button>
                            <div className="text-right shrink-0">
                              <div className="font-mono-num text-xs font-bold">{formatINR(order.totalAmount)}</div>
                              <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                                {formatDateIN(order.orderDate)}
                              </div>
                            </div>
                          </div>

                          {/* Ordered Products Preview */}
                          <div
                            className="rounded-md p-2 space-y-1 text-[11px]"
                            style={{ backgroundColor: 'var(--color-surface-subtle)' }}
                          >
                            {(order.items || []).slice(0, 3).map((it) => (
                              <div key={it.id} className="flex items-center justify-between gap-2">
                                <span className="truncate">{productName(it.product) || `Product #${it.productId}`}</span>
                                <span className="font-mono-num font-semibold shrink-0">
                                  {Number(it.orderedQty)} {unitCode(it.product?.unit)}
                                </span>
                              </div>
                            ))}
                            {(order.items || []).length > 3 && (
                              <div className="text-[10px] font-medium" style={{ color: 'var(--color-ink-muted)' }}>
                                +{order.items.length - 3} more item(s)
                              </div>
                            )}
                          </div>

                          {order.notes && (
                            <p className="text-[11px] line-clamp-2" style={{ color: 'var(--color-ink-muted)' }}>
                              {order.notes}
                            </p>
                          )}

                          {order.expectedDate && col.key !== 'VERIFIED' && (
                            <div className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                              <Clock className="h-3 w-3" />
                              Expected: {formatDateIN(order.expectedDate)}
                            </div>
                          )}

                          {/* Card Footer Actions */}
                          <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-1.5" style={{ borderColor: 'var(--color-border)' }}>
                            {canEdit ? (
                              <select
                                aria-label={`Move ${order.poNumber} status`}
                                value={col.key}
                                disabled={isMoving}
                                onChange={(e) => moveOrderStatus(order, e.target.value, false)}
                                className="rounded border px-1.5 py-1 text-[11px] font-medium"
                                style={{ borderColor: 'var(--color-border-strong)' }}
                              >
                                {TRACKING_COLUMNS.map((c) => (
                                  <option key={c.key} value={c.key}>{t(`suppliers.stages.${c.key}`)}</option>
                                ))}
                              </select>
                            ) : (
                              <span />
                            )}

                            <div className="flex items-center gap-1">
                              {canEdit && col.key === 'RECEIVED' && hasUnreceived && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  loading={isMoving}
                                  onClick={() => moveOrderStatus(order, 'VERIFIED', true)}
                                  title="Confirm receipt and add products to Inventory stock"
                                >
                                  {t('suppliers.verifyAndStockBtn')}
                                </Button>
                              )}
                              {canEdit && col.nextStatus && !(col.key === 'RECEIVED' && hasUnreceived) && (
                                <Button
                                  size="sm"
                                  variant={col.nextStatus === 'VERIFIED' ? 'primary' : 'secondary'}
                                  loading={isMoving}
                                  onClick={() => moveOrderStatus(order, col.nextStatus, false)}
                                >
                                  {col.nextStatus === 'DELIVERY_IN_PROGRESS'
                                    ? t('suppliers.placeOrderBtn')
                                    : col.nextStatus === 'RECEIVED'
                                    ? t('suppliers.markReceivedBtn')
                                    : t('suppliers.verifyOrderBtn')}{' '}
                                  <ArrowRight className="h-3 w-3" />
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" onClick={() => setSelectedOrder(order)} title="Inspect Order">
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: SUPPLIERS & PRODUCTS */}
      {activeTab === 'suppliers' && (
        <DataTable columns={supplierColumns} rows={filteredSuppliers} loading={loading} />
      )}

      {/* TAB 3: ORDER HISTORY */}
      {activeTab === 'history' && (
        <DataTable columns={historyColumns} rows={filteredHistoryOrders} loading={loading} />
      )}

      {/* MODAL: ADD / EDIT SUPPLIER (with Products Handled checklist) */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Supplier & Supplied Products' : 'Add Supplier'} size="lg">
        <form onSubmit={handleSaveSupplier} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Business Name *</label>
              <input required value={form.businessName} onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Contact Person</label>
              <input value={form.contactPerson} onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Phone *</label>
              <input required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">GSTIN</label>
              <input value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">City</label>
              <input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Payment Terms (Days)</label>
              <input type="number" value={form.paymentTermsDays} onChange={(e) => setForm((f) => ({ ...f, paymentTermsDays: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium mb-1">Address</label>
              <input value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
          </div>

          <div className="border-t pt-3" style={{ borderColor: 'var(--color-border)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <div className="text-xs font-bold">Products Handled by this Supplier ({form.productIds.length} selected)</div>
                <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                  Assign products supplied by this vendor for quick restocking and tracking.
                </div>
              </div>
              <input
                type="search"
                value={productPickerSearch}
                onChange={(e) => setProductPickerSearch(e.target.value)}
                placeholder="Filter products..."
                className="rounded-md border px-2.5 py-1 text-xs"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
            <div
              className="max-h-44 overflow-y-auto rounded-md border p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs"
              style={{ borderColor: 'var(--color-border)' }}
            >
              {products
                .filter((p) => {
                  const q = productPickerSearch.trim().toLowerCase();
                  return !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
                })
                .map((p) => {
                  const checked = form.productIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 rounded px-2 py-1 cursor-pointer hover:bg-[var(--color-surface-hover)]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setForm((f) => ({
                            ...f,
                            productIds: e.target.checked
                              ? [...f.productIds, p.id]
                              : f.productIds.filter((id) => id !== p.id),
                          }));
                        }}
                      />
                      <span className="truncate flex-1">{p.name}</span>
                      <span className="font-mono-num text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                        {formatINR(p.purchasePrice)}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Supplier</Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: LOW STOCK PRODUCTS */}
      <Modal
        open={lowStockModalOpen}
        onClose={() => setLowStockModalOpen(false)}
        title={t('suppliers.showLowStock')}
        subtitle="Products below their minimum stock level"
        size="lg"
      >
        <div className="space-y-3 text-xs">
          {lowStockProducts.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--color-ink-muted)' }}>
              No products are currently below the minimum stock level.
            </div>
          ) : (
            <div className="border rounded-md overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
              <table className="w-full text-left">
                <thead className="border-b" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                  <tr>
                    <th className="p-2" style={{ color: 'var(--color-ink)' }}>Product</th>
                    <th className="p-2" style={{ color: 'var(--color-ink)' }}>SKU</th>
                    <th className="p-2 text-right" style={{ color: 'var(--color-ink)' }}>On Hand</th>
                    <th className="p-2 text-right" style={{ color: 'var(--color-ink)' }}>Min Level</th>
                    <th className="p-2 text-right" style={{ color: 'var(--color-ink)' }}>Unit Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                  {lowStockProducts.map((p) => (
                    <tr key={p.id} className="cursor-pointer hover:bg-[var(--color-surface-subtle)]">
                      <td className="p-2">
                        <div className="font-medium">{p.name}</div>
                        <div className="font-mono-num text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>{p.sku}</div>
                      </td>
                      <td className="p-2 text-right">{p.availableStock ?? '—'} {p.unit?.shortCode || ''}</td>
                      <td className="p-2 text-right font-mono-num">{p.minStockLevel ?? '—'} {p.unit?.shortCode || ''}</td>
                      <td className="p-2 text-right font-mono-num">{formatINR(p.purchasePrice ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL: SUPPLIER DETAILS (Products Handled, Order History, Payable Ledger) */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.businessName || ''}
        subtitle={detail ? `${detail.supplierCode} · ${detail.contactPerson || 'Contact'}: ${detail.phone} · GSTIN ${detail.gstin || 'N/A'}` : ''}
        size="xl"
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Products Handled</div>
                <div className="font-mono-num text-base font-bold">{detail.suppliedProducts?.length || 0}</div>
              </div>
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Total Purchases</div>
                <div className="font-mono-num text-base font-bold">{formatINR(detail.summary.totalPurchases)}</div>
              </div>
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Total Payments</div>
                <div className="font-mono-num text-base font-bold">{formatINR(detail.summary.totalPayments)}</div>
              </div>
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Outstanding Payable</div>
                <div className="font-mono-num text-base font-bold" style={{ color: 'var(--color-warning)' }}>
                  {formatINR(detail.summary.outstandingAmount)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex gap-1.5">
                {[
                  { id: 'products', label: `Products Handled (${detail.suppliedProducts?.length || 0})` },
                  { id: 'orders', label: `Order History (${detail.purchaseOrders?.length || 0})` },
                  { id: 'ledger', label: `Payable Ledger (${detail.ledger?.length || 0})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className="px-3 py-1.5 rounded-md font-semibold cursor-pointer"
                    style={{
                      backgroundColor: detailTab === t.id ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                      color: detailTab === t.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {hasPermission('purchases.write') && (
                <Button size="sm" onClick={() => { setDetail(null); openPlaceOrderModal(detail.id); }}>
                  <Plus className="h-3.5 w-3.5" /> Place Order with Supplier
                </Button>
              )}
            </div>

            {/* Sub-tab: Products Handled */}
            {detailTab === 'products' && (
              <div className="space-y-3">
                {hasPermission('suppliers.write') && (
                  <div className="flex flex-wrap gap-2 items-center">
                    <select
                      value={linkProductId}
                      onChange={(e) => setLinkProductId(e.target.value)}
                      className="flex-1 min-w-[220px] rounded-md border px-2.5 py-1.5"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    >
                      <option value="">Assign another store product to this supplier...</option>
                      {products
                        .filter((p) => !(detail.suppliedProducts || []).some((sp) => sp.productId === p.id))
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku}) — Stock: {p.availableStock}
                          </option>
                        ))}
                    </select>
                    <Button size="sm" variant="secondary" disabled={!linkProductId} onClick={handleLinkProduct}>
                      <Plus className="h-3.5 w-3.5" /> Assign Product
                    </Button>
                  </div>
                )}

                <div className="border rounded-md overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
                  <table className="w-full text-left">
                    <thead className="border-b" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                      <tr>
                        <th className="p-2">Product</th>
                        <th className="p-2">Category</th>
                        <th className="p-2 text-right">Current Stock</th>
                        <th className="p-2 text-right">Supply Cost</th>
                        <th className="p-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                      {(detail.suppliedProducts || []).length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-4 text-center" style={{ color: 'var(--color-ink-muted)' }}>
                            No products mapped to this supplier yet.
                          </td>
                        </tr>
                      ) : (
                        detail.suppliedProducts.map((sp) => {
                          const isLow = sp.availableStock !== undefined && sp.minStockLevel !== undefined && Number(sp.availableStock) <= Number(sp.minStockLevel);
                          return (
                            <tr key={sp.productId}>
                              <td className="p-2">
                                <div className="font-medium">{sp.name}</div>
                                <div className="font-mono-num text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>{sp.sku}</div>
                              </td>
                              <td className="p-2">{sp.categoryName || '—'}</td>
                              <td className="p-2 text-right">
                                <Badge tone={isLow ? 'warning' : 'success'}>
                                  {sp.availableStock ?? '—'} {sp.unitShortCode || ''}
                                </Badge>
                              </td>
                              <td className="p-2 text-right font-mono-num">{formatINR(sp.supplyPrice ?? sp.lastCost ?? 0)}</td>
                              <td className="p-2 text-right">
                                <div className="inline-flex gap-1">
                                  {hasPermission('purchases.write') && (
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => {
                                        const prod = products.find((p) => p.id === sp.productId);
                                        setDetail(null);
                                        openPlaceOrderModal(detail.id, [
                                          {
                                            productId: String(sp.productId),
                                            orderedQty: Math.max(10, Number(sp.minStockLevel || 10)),
                                            unitCost: Number(sp.supplyPrice ?? prod?.purchasePrice ?? 0),
                                            taxRate: Number(prod?.taxRate ?? 5),
                                          },
                                        ]);
                                      }}
                                    >
                                      Order
                                    </Button>
                                  )}
                                  {hasPermission('suppliers.write') && sp.mapped && (
                                    <Button variant="ghost" size="sm" onClick={() => handleUnlinkProduct(sp.productId)} title="Unassign">
                                      <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--color-danger)' }} />
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Sub-tab: Supplier Order History */}
            {detailTab === 'orders' && (
              <div className="border rounded-md overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
                <table className="w-full text-left">
                  <thead className="border-b" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                    <tr>
                      <th className="p-2">Order #</th>
                      <th className="p-2">Date</th>
                      <th className="p-2">Products Ordered</th>
                      <th className="p-2 text-right">Amount</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                    {(detail.purchaseOrders || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-4 text-center" style={{ color: 'var(--color-ink-muted)' }}>
                          No stock orders placed with this supplier yet.
                        </td>
                      </tr>
                    ) : (
                      detail.purchaseOrders.map((po) => {
                        const st = getTrackingStatus(po);
                        const meta = TRACKING_META[st];
                        return (
                          <tr key={po.id} className="cursor-pointer hover:bg-[var(--color-surface-subtle)]" onClick={() => setSelectedOrder(po)}>
                            <td className="p-2 font-mono-num font-semibold">{po.poNumber}</td>
                            <td className="p-2 font-mono-num">{formatDateIN(po.orderDate)}</td>
                            <td className="p-2">
                              {(po.items || []).map((it) => `${it.product?.name || 'Item'} (×${Number(it.orderedQty)})`).join(', ') || '—'}
                            </td>
                            <td className="p-2 text-right font-mono-num font-semibold">{formatINR(po.totalAmount)}</td>
                            <td className="p-2">
                              <Badge tone={po.status === 'CANCELLED' ? 'danger' : meta.tone}>
                                {po.status === 'CANCELLED' ? 'Cancelled' : meta.title}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Sub-tab: Payable Ledger */}
            {detailTab === 'ledger' && (
              <div className="border rounded-md overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
                <table className="w-full text-left">
                  <thead className="border-b" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                    <tr>
                      <th className="p-2">Date</th>
                      <th className="p-2">Reference</th>
                      <th className="p-2">Details</th>
                      <th className="p-2 text-right">Credit (+)</th>
                      <th className="p-2 text-right">Paid (-)</th>
                      <th className="p-2 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                    {(detail.ledger || []).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-4 text-center" style={{ color: 'var(--color-ink-muted)' }}>
                          No ledger transactions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      detail.ledger.map((l, idx) => (
                        <tr key={idx}>
                          <td className="p-2 font-mono-num">{formatDateIN(l.date)}</td>
                          <td className="p-2 font-mono-num">{l.reference}</td>
                          <td className="p-2">{l.description}</td>
                          <td className="p-2 text-right font-mono-num">{l.credit ? formatINR(l.credit) : '—'}</td>
                          <td className="p-2 text-right font-mono-num">{l.debit ? formatINR(l.debit) : '—'}</td>
                          <td className="p-2 text-right font-mono-num font-semibold">{formatINR(l.balanceAfter)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL: PLACE STOCK ORDER */}
      <Modal open={orderModalOpen} onClose={() => setOrderModalOpen(false)} title="Place Supplier Stock Order" size="lg">
        <form onSubmit={handleCreateOrder} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium mb-1">Supplier *</label>
              <select
                required
                value={orderForm.supplierId}
                onChange={(e) => handleOrderSupplierChange(e.target.value)}
                className="w-full rounded-md border px-2.5 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.businessName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Initial Tracking Stage</label>
              <select
                value={orderForm.trackingStatus}
                onChange={(e) => setOrderForm((f) => ({ ...f, trackingStatus: e.target.value }))}
                className="w-full rounded-md border px-2.5 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              >
                {TRACKING_COLUMNS.map((c) => (
                  <option key={c.key} value={c.key}>{c.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Expected Delivery Date</label>
              <input
                type="date"
                value={orderForm.expectedDate}
                onChange={(e) => setOrderForm((f) => ({ ...f, expectedDate: e.target.value }))}
                className="w-full rounded-md border px-2.5 py-2"
                style={{ borderColor: 'var(--color-border-strong)' }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-3">
              <span className="font-semibold">Order Items</span>
              {selectedOrderSupplier?.suppliedProducts?.length > 0 && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer" style={{ color: 'var(--color-ink-muted)' }}>
                  <input
                    type="checkbox"
                    checked={showAllProductsInOrder}
                    onChange={(e) => setShowAllProductsInOrder(e.target.checked)}
                  />
                  Show all store products (default: {selectedOrderSupplier.suppliedProducts.length} supplied by vendor)
                </label>
              )}
            </div>
            <div className="flex gap-1.5">
              {orderForm.supplierId && (
                <Button type="button" size="sm" variant="secondary" onClick={autofillLowStockForSupplier}>
                  <Sparkles className="h-3 w-3" /> Auto-fill Low Stock
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => {
                  const first = availableOrderProducts[0];
                  setOrderForm((f) => ({
                    ...f,
                    items: [
                      ...f.items,
                      {
                        productId: first ? String(first.id) : '',
                        orderedQty: 10,
                        unitCost: first ? Number(first.purchasePrice) : 0,
                        taxRate: first ? Number(first.taxRate) : 5,
                      },
                    ],
                  }));
                }}
              >
                + Add Item
              </Button>
            </div>
          </div>

          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {orderForm.items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-end border rounded-md p-2" style={{ borderColor: 'var(--color-border)' }}>
                <div className="col-span-5">
                  <label className="block text-[10px] mb-0.5">Product</label>
                  <select
                    required
                    value={it.productId}
                    onChange={(e) => {
                      const prod = products.find((p) => String(p.id) === e.target.value);
                      setOrderForm((f) => ({
                        ...f,
                        items: f.items.map((row, i) =>
                          i === idx
                            ? {
                                ...row,
                                productId: e.target.value,
                                unitCost: prod ? Number(prod.purchasePrice) : row.unitCost,
                                taxRate: prod ? Number(prod.taxRate) : row.taxRate,
                              }
                            : row
                        ),
                      }));
                    }}
                    className="w-full rounded border px-2 py-1.5"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  >
                    <option value="">Select product</option>
                    {availableOrderProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stock: {p.availableStock}{p.isLowStock ? ' · LOW' : ''})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] mb-0.5">Qty</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={it.orderedQty}
                    onChange={(e) =>
                      setOrderForm((f) => ({
                        ...f,
                        items: f.items.map((row, i) => (i === idx ? { ...row, orderedQty: e.target.value } : row)),
                      }))
                    }
                    className="w-full rounded border px-2 py-1.5 font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] mb-0.5">Unit Cost (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={it.unitCost}
                    onChange={(e) =>
                      setOrderForm((f) => ({
                        ...f,
                        items: f.items.map((row, i) => (i === idx ? { ...row, unitCost: e.target.value } : row)),
                      }))
                    }
                    className="w-full rounded border px-2 py-1.5 font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] mb-0.5">GST %</label>
                  <input
                    type="number"
                    min="0"
                    max="28"
                    value={it.taxRate}
                    onChange={(e) =>
                      setOrderForm((f) => ({
                        ...f,
                        items: f.items.map((row, i) => (i === idx ? { ...row, taxRate: e.target.value } : row)),
                      }))
                    }
                    className="w-full rounded border px-2 py-1.5 font-mono-num"
                    style={{ borderColor: 'var(--color-border-strong)' }}
                  />
                </div>
                <div className="col-span-1 text-right">
                  {orderForm.items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setOrderForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--color-danger)' }} />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block font-medium mb-1">Order Notes</label>
            <input
              value={orderForm.notes}
              onChange={(e) => setOrderForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="e.g., Morning delivery required, check expiry dates..."
              className="w-full rounded-md border px-2.5 py-1.5"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
            <div className="font-mono-num">
              Estimated Total: <strong>{formatINR(orderPreviewTotals.total)}</strong>{' '}
              <span style={{ color: 'var(--color-ink-muted)' }}>(incl. {formatINR(orderPreviewTotals.tax)} GST)</span>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setOrderModalOpen(false)}>Cancel</Button>
              <Button type="submit" loading={saving}>Create Stock Order</Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* MODAL: ORDER DETAILS & TRACKING */}
      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Stock Order ${selectedOrder?.poNumber || ''}`}
        subtitle={selectedOrder ? `${selectedOrder.supplier?.businessName || ''} · ${selectedOrder.supplier?.phone || ''} · Placed ${formatDateIN(selectedOrder.orderDate)}` : ''}
        size="lg"
      >
        {selectedOrder && (() => {
          const st = getTrackingStatus(selectedOrder);
          const hasUnreceived = (selectedOrder.items || []).some(
            (it) => Number(it.orderedQty) > Number(it.receivedQty || 0)
          );
          return (
            <div className="space-y-4 text-xs">
              {/* 4-Stage Visual Stepper */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TRACKING_COLUMNS.map((c) => {
                  const isCurrent = st === c.key;
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      disabled={!hasPermission('purchases.write') || selectedOrder.status === 'CANCELLED' || movingOrderId === selectedOrder.id}
                      onClick={() => moveOrderStatus(selectedOrder, c.key, false)}
                      className="rounded-lg border p-2.5 text-left transition-all cursor-pointer disabled:cursor-default"
                      style={{
                        backgroundColor: isCurrent ? 'var(--color-active-bg)' : 'var(--color-surface-subtle)',
                        color: isCurrent ? 'var(--color-active-fg)' : 'var(--color-ink)',
                        borderColor: isCurrent ? 'var(--color-active-border)' : 'var(--color-border)',
                      }}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        <Icon className="h-3.5 w-3.5" />
                        <span>{c.title}</span>
                      </div>
                      <div className="text-[10px] mt-0.5 opacity-80">
                        {isCurrent ? 'Current Stage' : 'Click to move'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="border rounded-md overflow-hidden" style={{ borderColor: 'var(--color-border)' }}>
                <table className="w-full text-left">
                  <thead className="border-b" style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}>
                    <tr>
                      <th className="p-2">Product</th>
                      <th className="p-2 text-right">Ordered</th>
                      <th className="p-2 text-right">Received</th>
                      <th className="p-2 text-right">Unit Cost</th>
                      <th className="p-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                    {(selectedOrder.items || []).map((it) => (
                      <tr key={it.id}>
                        <td className="p-2">
                          <div className="font-medium">{productName(it.product)}</div>
                          <div className="font-mono-num text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>{it.product?.sku}</div>
                        </td>
                        <td className="p-2 text-right font-mono-num">{Number(it.orderedQty)}</td>
                        <td className="p-2 text-right font-mono-num">{Number(it.receivedQty || 0)}</td>
                        <td className="p-2 text-right font-mono-num">{formatINR(it.unitCost)}</td>
                        <td className="p-2 text-right font-mono-num font-semibold">{formatINR(it.totalAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedOrder.notes && (
                <div className="erp-card-subtle p-2.5">
                  <span className="font-semibold">Notes: </span>{selectedOrder.notes}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => downloadPoPdf(selectedOrder)}>
                    <FileDown className="h-3.5 w-3.5" /> Download PO PDF
                  </Button>
                  {hasPermission('purchases.write') && hasUnreceived && selectedOrder.status !== 'CANCELLED' && (
                    <Button
                      size="sm"
                      loading={movingOrderId === selectedOrder.id}
                      onClick={() => moveOrderStatus(selectedOrder, 'VERIFIED', true)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verify &amp; Add Stock to Inventory
                    </Button>
                  )}
                </div>
                <div className="font-mono-num text-sm font-bold">
                  Order Total: {formatINR(selectedOrder.totalAmount)}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* MODAL: RECORD SUPPLIER PAYMENT */}
      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title={`Pay ${payModal?.businessName || ''}`} size="sm">
        <form onSubmit={handlePayment} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Amount (₹) *</label>
            <input type="number" step="0.01" min="0.01" required value={payForm.amount} onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Payment Method</label>
            <select value={payForm.method} onChange={(e) => setPayForm((f) => ({ ...f, method: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }}>
              <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="CHEQUE">Cheque</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reference / UTR</label>
            <input value={payForm.reference} onChange={(e) => setPayForm((f) => ({ ...f, reference: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPayModal(null)}>Cancel</Button>
            <Button type="submit" loading={saving}>Record Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
