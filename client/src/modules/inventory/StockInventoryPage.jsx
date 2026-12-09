import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Package, Boxes, ClockAlert, Tags } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { ProductsPage } from '../products/ProductsPage';
import { InventoryPage } from './InventoryPage';
import { ExpiryPage } from '../expiry/ExpiryPage';
import { CategoriesPage } from '../categories/CategoriesPage';

export function StockInventoryPage({ defaultTab = 'products' }) {
  const { lang, t } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedTab = searchParams.get('tab');
  const lowStockParam = searchParams.get('lowStockOnly') === 'true';
  const initialTab =
    requestedTab || (lowStockParam ? 'stock' : defaultTab);

  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (requestedTab && ['products', 'stock', 'expiry', 'categories'].includes(requestedTab)) {
      setActiveTab(requestedTab);
    } else if (lowStockParam) {
      setActiveTab('stock');
    }
  }, [requestedTab, lowStockParam]);

  const tabs = [
    {
      id: 'products',
      label: lang === 'ta' ? 'பொருட்கள் & இருப்பு' : 'Products & Stock',
      icon: Package,
    },
    {
      id: 'stock',
      label: lang === 'ta' ? 'இருப்பு கட்டுப்பாடு & நகர்வு' : 'Stock Control & Movements',
      icon: Boxes,
    },
    {
      id: 'expiry',
      label: lang === 'ta' ? 'காலாவதி & FEFO' : 'Expiry & FEFO Alerts',
      icon: ClockAlert,
    },
    {
      id: 'categories',
      label: lang === 'ta' ? 'வகைகள் & பிராண்டுகள்' : 'Categories & Brands',
      icon: Tags,
    },
  ];

  const switchTab = (id) => {
    setActiveTab(id);
    setSearchParams(id === 'products' ? {} : { tab: id });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: t('common.brandName') }, { label: t('nav.stockInventory') }]}
        title={lang === 'ta' ? 'சரக்கு & இருப்பு மேலாண்மை' : 'Stock & Inventory Management'}
        subtitle={
          lang === 'ta'
            ? 'புதிய பொருட்கள், விலை, இருப்பு அளவு, காலாவதி தேதி மற்றும் குறைந்த இருப்பு எச்சரிக்கைகளை நிர்வகிக்கவும்.'
            : 'Add and update products with prices, stock quantities, and expiry dates; monitor low stock and FEFO expiry windows.'
        }
      />

      <div
        className="inline-flex p-1 rounded-xl border gap-1 flex-wrap"
        style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)' }}
        role="tablist"
      >
        {tabs.map((tb) => {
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
                backgroundColor: active ? 'var(--color-ink)' : 'transparent',
                color: active ? 'var(--color-accent)' : 'var(--color-ink-muted)',
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              {tb.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'products' && <ProductsPage embedded />}
      {activeTab === 'stock' && <InventoryPage embedded />}
      {activeTab === 'expiry' && <ExpiryPage embedded />}
      {activeTab === 'categories' && <CategoriesPage embedded />}
    </div>
  );
}
