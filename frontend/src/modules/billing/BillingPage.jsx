import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ScanBarcode,
  FileSpreadsheet,
  ShoppingBag,
  ReceiptText,
  ClipboardList,
  Mic,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { api } from '../../services/api';
import { PageHeader } from '../../components/ui/PageHeader';
import { PosPage } from './PosPage';
import { RetailSalesEntry } from './RetailSalesEntry';
import { OnlineOrdersPage } from './OnlineOrdersPage';
import { SalesPage } from './SalesPage';
import { QuotationsPage } from './QuotationsPage';
import { PickingAssistantPage } from './PickingAssistantPage';

export function BillingPage() {
  const { hasPermission } = useAuth();
  const { t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const [pendingOnlineCount, setPendingOnlineCount] = useState(0);

  const availableTabs = [
    hasPermission('pos.access') && { id: 'offline', label: t('billing.tabs.offline'), icon: ScanBarcode },
    hasPermission('pos.access') && { id: 'retail-sales', label: t('nav.retailSales'), icon: FileSpreadsheet },
    hasPermission('orders.view') && { id: 'online', label: t('billing.tabs.online'), icon: ShoppingBag, badge: pendingOnlineCount },
    hasPermission('sales.view') && { id: 'invoices', label: t('billing.tabs.invoices'), icon: ReceiptText },
    hasPermission('pos.access') && { id: 'quotations', label: t('nav.quotations'), icon: ClipboardList },
    hasPermission('pos.access') && { id: 'picking', label: t('billing.tabs.picking'), icon: Mic },
  ].filter(Boolean);

  const requested = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(
    availableTabs.find((tb) => tb.id === requested)?.id || availableTabs[0]?.id || 'offline'
  );

  useEffect(() => {
    if (requested && availableTabs.some((tb) => tb.id === requested)) {
      setActiveTab(requested);
    }
  }, [requested]);

  useEffect(() => {
    if (!hasPermission('orders.view')) return;
    api
      .get('/online-orders?limit=50')
      .then((res) => {
        const rows = res.data.data || [];
        setPendingOnlineCount(rows.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status)).length);
      })
      .catch(() => {});
  }, [activeTab]);

  const switchTab = (id) => {
    setActiveTab(id);
    setSearchParams(id === 'offline' ? {} : { tab: id });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: t('common.brandName') }, { label: t('nav.billing') }]}
        title={t('billing.title')}
        subtitle={t('billing.subtitle')}
      />

      <div
        className="inline-flex p-1 rounded-xl border gap-1 flex-wrap"
        style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
        role="tablist"
      >
        {availableTabs.map((tb) => {
          const Icon = tb.icon;
          const active = activeTab === tb.id;
          return (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tb.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--color-active-bg)' : 'transparent',
                color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tb.label}</span>
              {tb.badge > 0 && (
                <span
                  className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold"
                  style={{
                    backgroundColor: active ? 'var(--color-accent)' : 'var(--color-danger-solid)',
                    color: active ? 'var(--color-accent-ink)' : '#fff',
                  }}
                >
                  {tb.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'offline' && <PosPage />}
      {activeTab === 'retail-sales' && <RetailSalesEntry onViewBills={() => switchTab('invoices')} />}
      {activeTab === 'online' && <OnlineOrdersPage embedded />}
      {activeTab === 'invoices' && <SalesPage embedded />}
      {activeTab === 'quotations' && <QuotationsPage />}
      {activeTab === 'picking' && <PickingAssistantPage embedded />}
    </div>
  );
}
