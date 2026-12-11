import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Inbox,
  AlertTriangle,
  ClockAlert,
  ReceiptText,
  ShoppingBag,
  Wallet,
  RefreshCw,
  CheckCheck,
  CheckCircle2,
  Circle,
  FileDown,
  Plus,
  Trash2,
  Search,
  MailOpen,
  Mail,
  ArrowRight,
  ListChecks,
} from 'lucide-react';
import { api, getErrorMessage, NOTIFICATIONS_UPDATED_EVENT } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { formatINR, formatDateTimeIN } from '../../utils/formatters';
import { downloadSaleInvoicePdf } from '../../utils/exportUtils';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

const CATEGORY_META = {
  LOW_STOCK: { labelEn: 'Low Stock', labelTa: 'குறைந்த இருப்பு', tone: 'warning', icon: AlertTriangle },
  EXPIRY: { labelEn: 'Expiry', labelTa: 'காலாவதி', tone: 'danger', icon: ClockAlert },
  BILL: { labelEn: 'Bill / Invoice', labelTa: 'பில் / ரசீது', tone: 'success', icon: ReceiptText },
  ONLINE_ORDER: { labelEn: 'Online Order', labelTa: 'ஆன்லைன் ஆர்டர்', tone: 'accent', icon: ShoppingBag },
  CUSTOMER_CREDIT: { labelEn: 'Credit Due', labelTa: 'கடன் நிலுவை', tone: 'warning', icon: Wallet },
  PURCHASE_ORDER: { labelEn: 'Supplier Order', labelTa: 'சப்ளையர் ஆர்டர்', tone: 'info', icon: Inbox },
  SYSTEM_SCAN: { labelEn: 'System Scan', labelTa: 'கணினி சோதனை', tone: 'neutral', icon: Inbox },
};

export function NotificationsPage() {
  const toast = useToast();
  const { lang, t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramId = searchParams.get('id') ? Number(searchParams.get('id')) : null;

  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);

  const [filter, setFilter] = useState('all'); // all | unread | LOW_STOCK | EXPIRY | BILL | ONLINE_ORDER | completed
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(paramId);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const selectedIdRef = useRef(paramId);
  selectedIdRef.current = selectedId;

  const loadInbox = async (preserveSelection = true, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/notifications');
      const list = res.data.data.items || [];
      setItems(list);
      setUnreadCount(res.data.data.unreadCount || 0);
      const currentSelected = selectedIdRef.current;
      if (paramId && list.some((n) => n.id === paramId)) {
        setSelectedId(paramId);
      } else if (!preserveSelection || !list.some((n) => n.id === currentSelected)) {
        const firstUnread = list.find((n) => !n.isCompleted && !n.isRead);
        const firstActive = firstUnread || list.find((n) => !n.isCompleted) || list[0];
        setSelectedId(firstActive?.id || null);
      }
    } catch (err) {
      if (!silent) toast.error(getErrorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadInbox(false);
    const onLiveRefresh = () => {
      loadInbox(true, true);
    };
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, onLiveRefresh);
    window.addEventListener('focus', onLiveRefresh);
    window.addEventListener('storage', onLiveRefresh);
    const pollId = setInterval(onLiveRefresh, 15000);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, onLiveRefresh);
      window.removeEventListener('focus', onLiveRefresh);
      window.removeEventListener('storage', onLiveRefresh);
      clearInterval(pollId);
    };
  }, []);

  useEffect(() => {
    if (paramId && items.some((n) => n.id === paramId)) {
      setSelectedId(paramId);
    }
  }, [paramId, items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((n) => {
        if (filter === 'completed') {
          if (!n.isCompleted) return false;
        } else {
          if (n.isCompleted && filter !== 'BILL') return false;
          if (filter === 'unread' && n.isRead) return false;
          if (['LOW_STOCK', 'EXPIRY', 'BILL', 'ONLINE_ORDER'].includes(filter) && n.category !== filter) {
            return false;
          }
        }
        if (!q) return true;
        return (
          (n.title || '').toLowerCase().includes(q) ||
          (n.message || '').toLowerCase().includes(q) ||
          (n.metadata?.invoiceNumber || '').toLowerCase().includes(q) ||
          (n.metadata?.productName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.isRead) !== Boolean(b.isRead)) return a.isRead ? 1 : -1;
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
  }, [items, filter, search]);

  const selected = useMemo(
    () => items.find((n) => n.id === selectedId) || filteredItems[0] || null,
    [items, selectedId, filteredItems]
  );

  const updateItemLocal = (updated) => {
    if (!updated) return;
    setItems((prev) => {
      const next = prev.map((x) => (x.id === updated.id ? updated : x));
      setUnreadCount(next.filter((x) => !x.isRead && !x.isCompleted).length);
      return next;
    });
  };

  const selectMessage = async (msg) => {
    setSelectedId(msg.id);
    if (searchParams.get('id') !== String(msg.id)) {
      setSearchParams({ id: String(msg.id) }, { replace: true });
    }
    if (!msg.isRead) {
      try {
        const res = await api.patch(`/notifications/${msg.id}/read`, { isRead: true });
        updateItemLocal(res.data.data || { ...msg, isRead: true });
      } catch {
        // ignore silent read errors
      }
    }
  };

  const handleScanAlerts = async () => {
    setScanning(true);
    try {
      await api.post('/notifications/scan');
      await loadInbox(true);
      toast.success(lang === 'ta' ? 'நேரடி எச்சரிக்கைகள் புதுப்பிக்கப்பட்டன' : 'Live store alerts scanned into inbox');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setScanning(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/mark-all-read');
      await loadInbox(true);
      toast.success(lang === 'ta' ? 'அனைத்தும் படித்ததாக குறிக்கப்பட்டது' : 'All messages marked read');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const toggleRead = async (msg) => {
    try {
      const res = await api.patch(`/notifications/${msg.id}/read`, { isRead: !msg.isRead });
      updateItemLocal(res.data.data || { ...msg, isRead: !msg.isRead });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const toggleComplete = async (msg) => {
    try {
      const res = await api.patch(`/notifications/${msg.id}/complete`, { isCompleted: !msg.isCompleted });
      updateItemLocal(res.data.data);
      toast.success(
        !msg.isCompleted
          ? lang === 'ta' ? 'செய்தி முடிந்ததாக குறிக்கப்பட்டது' : 'Message marked completed'
          : lang === 'ta' ? 'செய்தி மீண்டும் திறக்கப்பட்டது' : 'Message reopened'
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const toggleSubtask = async (msg, subtask) => {
    try {
      const res = await api.patch(`/notifications/${msg.id}/subtasks/${subtask.id}`, {
        done: !subtask.done,
      });
      updateItemLocal(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const addSubtask = async (e) => {
    e.preventDefault();
    if (!selected || !newSubtaskText.trim()) return;
    try {
      const res = await api.post(`/notifications/${selected.id}/subtasks`, {
        text: newSubtaskText.trim(),
      });
      updateItemLocal(res.data.data);
      setNewSubtaskText('');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const deleteSubtask = async (msg, subId) => {
    try {
      const res = await api.delete(`/notifications/${msg.id}/subtasks/${subId}`);
      updateItemLocal(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const downloadBillPdf = async (saleId, invoiceNumber) => {
    if (!saleId) return;
    setDownloadingPdf(true);
    try {
      await downloadSaleInvoicePdf(saleId, invoiceNumber);
    } catch {
      toast.error('Failed to download bill PDF');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const stats = useMemo(() => {
    const active = items.filter((i) => !i.isCompleted);
    const pendingTasks = active.reduce(
      (sum, i) => sum + (i.subtasks || []).filter((st) => !st.done).length,
      0
    );
    const billsCount = items.filter((i) => i.category === 'BILL').length;
    const completedCount = items.filter((i) => i.isCompleted).length;
    return { unread: unreadCount, activeCount: active.length, pendingTasks, billsCount, completedCount };
  }, [items, unreadCount]);

  const filterTabs = [
    { id: 'all', label: `${lang === 'ta' ? 'அனைத்தும்' : 'Inbox'} (${stats.activeCount})` },
    { id: 'unread', label: `${lang === 'ta' ? 'படிக்காதவை' : 'Unread'} (${stats.unread})` },
    { id: 'LOW_STOCK', label: lang === 'ta' ? 'குறைந்த இருப்பு' : 'Low Stock' },
    { id: 'EXPIRY', label: lang === 'ta' ? 'காலாவதி' : 'Expiry' },
    { id: 'BILL', label: lang === 'ta' ? 'பில்கள்' : 'Bills & PDFs' },
    { id: 'ONLINE_ORDER', label: lang === 'ta' ? 'ஆன்லைன் ஆர்டர்' : 'Online Orders' },
    { id: 'completed', label: lang === 'ta' ? 'முடிந்தவை' : 'Completed' },
  ];

  const getCategoryInfo = (cat) => CATEGORY_META[cat] || CATEGORY_META.SYSTEM_SCAN;

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: t('common.brandName') }, { label: t('nav.notifications') }]}
        title={lang === 'ta' ? 'அறிவிப்புகள் இன்பாக்ஸ்' : 'Notifications Inbox'}
        subtitle={
          lang === 'ta'
            ? 'குறைந்த இருப்பு, காலாவதி எச்சரிக்கைகள், வெற்றிகரமான பில் PDF-கள் மற்றும் துணைப் பணிகளை இங்கே நிர்வகிக்கவும்.'
            : 'Actionable inbox for low stock, product expirations, generated bill PDFs, and task checklists.'
        }
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleMarkAllRead}>
              <CheckCheck className="h-3.5 w-3.5" /> {t('nav.markAllRead')}
            </Button>
            <Button size="sm" loading={scanning} onClick={handleScanAlerts}>
              <RefreshCw className="h-3.5 w-3.5" /> {t('nav.scanAlerts')}
            </Button>
          </>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className="erp-card p-3.5 text-left cursor-pointer hover:opacity-90 transition-opacity"
        >
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {lang === 'ta' ? 'படிக்காத செய்திகள்' : 'Unread Messages'}
          </div>
          <div className="font-mono-num text-xl font-bold mt-1" style={{ color: stats.unread > 0 ? 'var(--color-danger)' : 'var(--color-ink)' }}>
            {stats.unread}
          </div>
        </button>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {lang === 'ta' ? 'நிலுவை துணைப் பணிகள்' : 'Open Subtasks'}
          </div>
          <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--color-warning)' }}>
            {stats.pendingTasks}
          </div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {lang === 'ta' ? 'பில் & ரசீதுகள்' : 'Bill Notifications'}
          </div>
          <div className="font-mono-num text-xl font-bold mt-1" style={{ color: 'var(--color-success)' }}>
            {stats.billsCount}
          </div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {lang === 'ta' ? 'முடிந்த செய்திகள்' : 'Completed'}
          </div>
          <div className="font-mono-num text-xl font-bold mt-1">{stats.completedCount}</div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="erp-card p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {filterTabs.map((ft) => {
            const active = filter === ft.id;
            return (
              <button
                key={ft.id}
                type="button"
                onClick={() => setFilter(ft.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface)',
                  color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                  borderColor: active ? 'var(--color-active-border)' : 'var(--color-border)',
                }}
              >
                {ft.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--color-ink-muted)' }} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'ta' ? 'செய்தி, பில் #, பொருள் தேடுக...' : 'Search message, bill #, product...'}
            className="w-full rounded-md border pl-8 pr-3 py-1.5 text-xs"
            style={{ borderColor: 'var(--color-border-strong)' }}
          />
        </div>
      </div>

      {/* 2-Pane Inbox Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Message List */}
        <div className="lg:col-span-5 erp-card overflow-hidden">
          <div className="px-3.5 py-2.5 border-b text-xs font-semibold flex items-center justify-between" style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}>
            <span>{lang === 'ta' ? 'செய்திகள்' : 'Messages'} ({filteredItems.length})</span>
            <span style={{ color: 'var(--color-ink-muted)' }}>{unreadCount} {lang === 'ta' ? 'புதியது' : 'unread'}</span>
          </div>

          <div className="max-h-[560px] overflow-y-auto divide-y" style={{ borderColor: 'var(--color-border)' }}>
            {loading ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                {t('common.loading')}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--color-ink-muted)' }}>
                {lang === 'ta' ? 'இந்த பிரிவில் செய்திகள் இல்லை.' : 'No messages in this folder.'}
              </div>
            ) : (
              filteredItems.map((msg) => {
                const meta = getCategoryInfo(msg.category);
                const Icon = meta.icon;
                const isSelected = selected?.id === msg.id;
                const subtasks = msg.subtasks || [];
                const doneCount = subtasks.filter((s) => s.done).length;

                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => selectMessage(msg)}
                    className="w-full text-left p-3.5 transition-colors cursor-pointer hover:bg-[var(--color-surface-hover)]"
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--color-accent-soft)'
                        : !msg.isRead
                        ? 'var(--color-surface)'
                        : 'var(--color-surface-subtle)',
                      borderLeft: isSelected ? '3px solid var(--color-accent-text)' : '3px solid transparent',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {!msg.isRead && !msg.isCompleted && (
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: 'var(--color-danger)' }} />
                        )}
                        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-ink-muted)' }} />
                        <span className={`text-xs truncate ${!msg.isRead ? 'font-bold' : 'font-semibold'}`}>
                          {msg.title}
                        </span>
                      </div>
                      <Badge tone={meta.tone}>
                        {lang === 'ta' ? meta.labelTa : meta.labelEn}
                      </Badge>
                    </div>

                    <p className="text-[11px] mt-1 line-clamp-2" style={{ color: 'var(--color-ink-muted)' }}>
                      {msg.message}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>
                      <span className="font-mono-num">{formatDateTimeIN(msg.createdAt)}</span>
                      <div className="flex items-center gap-2">
                        {msg.category === 'BILL' && msg.entityId && (
                          <span className="px-1.5 py-0.5 rounded font-semibold" style={{ backgroundColor: 'var(--color-success-soft)', color: 'var(--color-success)' }}>
                            PDF
                          </span>
                        )}
                        {subtasks.length > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono-num font-semibold">
                            <ListChecks className="h-3 w-3" />
                            {doneCount}/{subtasks.length}
                          </span>
                        )}
                        {msg.isCompleted && (
                          <span className="font-semibold" style={{ color: 'var(--color-success)' }}>✓ Done</span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Message Reader & Subtasks Panel */}
        <div className="lg:col-span-7 erp-card p-5 min-h-[420px]">
          {!selected ? (
            <div className="h-full py-16 text-center text-sm" style={{ color: 'var(--color-ink-muted)' }}>
              {lang === 'ta' ? 'விவரங்களைப் பார்க்க ஒரு செய்தியைத் தேர்ந்தெடுக்கவும்.' : 'Select a notification message from the inbox to inspect details and subtasks.'}
            </div>
          ) : (() => {
            const meta = getCategoryInfo(selected.category);
            const Icon = meta.icon;
            const subtasks = selected.subtasks || [];
            const doneCount = subtasks.filter((s) => s.done).length;
            const pct = subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : 0;

            return (
              <div className="space-y-5">
                {/* Message Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={meta.tone}>
                        <Icon className="h-3 w-3 mr-1" />
                        {lang === 'ta' ? meta.labelTa : meta.labelEn}
                      </Badge>
                      <Badge tone={selected.severity === 'CRITICAL' ? 'danger' : selected.severity === 'WARNING' ? 'warning' : 'neutral'}>
                        {selected.severity}
                      </Badge>
                      {selected.isCompleted && (
                        <Badge tone="success">{lang === 'ta' ? 'முடிந்தது' : 'Completed'}</Badge>
                      )}
                    </div>
                    <h2 className="text-lg font-bold leading-snug">{selected.title}</h2>
                    <div className="text-xs font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
                      {formatDateTimeIN(selected.createdAt)}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button variant="secondary" size="sm" onClick={() => toggleRead(selected)}>
                      {selected.isRead ? <Mail className="h-3.5 w-3.5" /> : <MailOpen className="h-3.5 w-3.5" />}
                      {selected.isRead
                        ? lang === 'ta' ? 'படிக்காததாக குறி' : 'Mark Unread'
                        : lang === 'ta' ? 'படித்ததாக குறி' : 'Mark Read'}
                    </Button>
                    <Button
                      size="sm"
                      variant={selected.isCompleted ? 'secondary' : 'primary'}
                      onClick={() => toggleComplete(selected)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {selected.isCompleted
                        ? lang === 'ta' ? 'மீண்டும் திற' : 'Reopen'
                        : lang === 'ta' ? 'செய்தியை முடி' : 'Complete Message'}
                    </Button>
                  </div>
                </div>

                {/* Message Body */}
                <p className="text-sm leading-relaxed">{selected.message}</p>

                {/* Context & Direct Action Card (Bill PDF, Restock, Expiry, Online Order) */}
                {selected.category === 'BILL' && selected.entityType === 'SALE' && selected.entityId && (
                  <div
                    className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3"
                    style={{ backgroundColor: 'var(--color-success-soft)', borderColor: '#CBE7D5' }}
                  >
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold text-sm" style={{ color: 'var(--color-success)' }}>
                        {lang === 'ta' ? 'பில் / வரி ரசீது தயார்' : 'Customer Tax Invoice Ready'}
                      </div>
                      <div className="font-mono-num">
                        {selected.metadata?.invoiceNumber ? `Invoice: ${selected.metadata.invoiceNumber}` : `Sale #${selected.entityId}`}
                        {selected.metadata?.totalAmount !== undefined ? ` · ${formatINR(selected.metadata.totalAmount)}` : ''}
                        {selected.metadata?.channel ? ` · ${selected.metadata.channel}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/billing?tab=invoices`}>
                        <Button variant="secondary" size="sm">
                          {lang === 'ta' ? 'பில்களைப் பார்' : 'View Invoices'} <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        loading={downloadingPdf}
                        onClick={() => downloadBillPdf(selected.entityId, selected.metadata?.invoiceNumber)}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                        {lang === 'ta' ? 'பில் PDF பதிவிறக்கு' : 'Download Bill PDF'}
                      </Button>
                    </div>
                  </div>
                )}

                {selected.category === 'LOW_STOCK' && (
                  <div className="erp-card-subtle p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      {lang === 'ta'
                        ? 'சப்ளையரிடம் இந்த பொருளுக்கு உடனடியாக ஆர்டர் செய்யலாம்.'
                        : 'Raise a restock order directly with the responsible supplier or inspect low stock.'}
                    </span>
                    <div className="flex gap-2">
                      <Link to="/inventory?lowStockOnly=true">
                        <Button variant="secondary" size="sm">{lang === 'ta' ? 'குறைந்த இருப்பு' : 'View Low Stock'}</Button>
                      </Link>
                      <Link to="/suppliers?newOrder=1">
                        <Button size="sm">
                          {lang === 'ta' ? 'சப்ளையரிடம் ஆர்டர் செய்' : 'Order from Supplier'} <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                )}

                {selected.category === 'EXPIRY' && (
                  <div className="erp-card-subtle p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      {lang === 'ta'
                        ? 'காலாவதி & FEFO பிரிவில் தள்ளுபடி அல்லது நீக்கம் செய்யவும்.'
                        : 'Review expired and near-expiry batches in Stock & Inventory → Expiry & FEFO.'}
                    </span>
                    <Link to="/inventory?tab=expiry">
                      <Button size="sm">
                        {lang === 'ta' ? 'காலாவதி மேலாண்மை' : 'Open Expiry & FEFO'} <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                )}

                {selected.category === 'ONLINE_ORDER' && (
                  <div className="erp-card-subtle p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      {lang === 'ta'
                        ? 'ஆன்லைன் ஆர்டர் பில்லிங்கில் இந்த ஆர்டரை நிறைவேற்றவும்.'
                        : 'Confirm stock, generate the customer bill, and dispatch from Billing → Online Orders.'}
                    </span>
                    <Link to="/billing?tab=online">
                      <Button size="sm">
                        {lang === 'ta' ? 'ஆன்லைன் ஆர்டர் பில்லிங்' : 'Open Online Order Billing'} <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                )}

                {selected.category === 'CUSTOMER_CREDIT' && (
                  <div className="erp-card-subtle p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      {lang === 'ta' ? 'வாடிக்கையாளர் கடன் வசூல் பதிவேட்டைத் திறக்கவும்.' : 'Open Collections & Credit to record payment.'}
                    </span>
                    <Link to="/credit">
                      <Button size="sm">
                        {lang === 'ta' ? 'கடன் வசூல்' : 'Open Credit Ledger'} <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                )}

                {/* Subtasks Checklist */}
                <div className="border-t pt-4 space-y-3" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <ListChecks className="h-4 w-4" />
                      <span>{lang === 'ta' ? 'துணைப் பணிகள் (Subtasks)' : 'Action Subtasks'}</span>
                    </div>
                    <span className="font-mono-num text-xs font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                      {doneCount} / {subtasks.length} ({pct}%)
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--color-surface-subtle)' }}>
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: pct === 100 ? 'var(--color-success)' : 'var(--color-accent)',
                      }}
                    />
                  </div>

                  {/* Checklist Items */}
                  <div className="space-y-1.5">
                    {subtasks.length === 0 ? (
                      <p className="text-xs py-2" style={{ color: 'var(--color-ink-muted)' }}>
                        {lang === 'ta' ? 'துணைப் பணிகள் இல்லை. கீழே சேர்க்கவும்.' : 'No subtasks yet. Add one below to track your work.'}
                      </p>
                    ) : (
                      subtasks.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                          style={{
                            borderColor: 'var(--color-border)',
                            backgroundColor: st.done ? 'var(--color-surface-subtle)' : 'var(--color-surface)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSubtask(selected, st)}
                            className="flex items-center gap-2.5 flex-1 text-left cursor-pointer"
                          >
                            {st.done ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--color-success)' }} />
                            ) : (
                              <Circle className="h-4 w-4 shrink-0" style={{ color: 'var(--color-ink-muted)' }} />
                            )}
                            <span className={st.done ? 'line-through opacity-60' : 'font-medium'}>
                              {st.text}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteSubtask(selected, st.id)}
                            className="p-1 rounded hover:bg-[var(--color-surface-hover)] cursor-pointer"
                            aria-label="Delete subtask"
                          >
                            <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--color-ink-muted)' }} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add Custom Subtask */}
                  <form onSubmit={addSubtask} className="flex gap-2 pt-1">
                    <input
                      value={newSubtaskText}
                      onChange={(e) => setNewSubtaskText(e.target.value)}
                      placeholder={lang === 'ta' ? 'புதிய துணைப் பணி சேர்க்க...' : 'Add a small subtask to this message...'}
                      className="flex-1 rounded-lg border px-3 py-1.5 text-xs"
                      style={{ borderColor: 'var(--color-border-strong)' }}
                    />
                    <Button type="submit" size="sm" variant="secondary" disabled={!newSubtaskText.trim()}>
                      <Plus className="h-3.5 w-3.5" /> {t('common.add')}
                    </Button>
                  </form>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
