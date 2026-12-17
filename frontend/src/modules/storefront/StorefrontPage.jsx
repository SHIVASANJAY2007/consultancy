import { useMemo, useRef } from 'react';
import { PackageSearch } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { Button } from '../../components/ui/Button';
import { MorphingInfinity } from '@/components/loading-ui/morphing-infinity';
import { StorefrontHero } from './components/StorefrontHero';
import { CategoryRail } from './components/CategoryRail';
import { ProductCard } from './components/ProductCard';
import { useStorefront } from './StorefrontShell';

export function StorefrontPage() {
  const { t, productName, categoryName, brandName } = useLanguage();
  const catalogSectionRef = useRef(null);

  const {
    catalog,
    loading,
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
    cartQtyById,
    isAuthenticated,
    openProductOrPromptLogin,
    freeThreshold,
    storePhoneClean,
    addToCart,
    updateQty,
  } = useStorefront();

  const categoryCounts = useMemo(() => {
    const map = new Map();
    catalog.products.forEach((p) => {
      const key = String(p.categoryId);
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [catalog.products]);

  const inStockCount = useMemo(
    () => catalog.products.filter((p) => p.inStock).length,
    [catalog.products]
  );

  const topDeals = useMemo(() => {
    return [...catalog.products]
      .filter((p) => p.inStock && Number(p.mrp) > Number(p.sellingPrice))
      .sort((a, b) => {
        const pctA = a.mrp > 0 ? (a.mrp - a.sellingPrice) / a.mrp : 0;
        const pctB = b.mrp > 0 ? (b.mrp - b.sellingPrice) / b.mrp : 0;
        return pctB - pctA;
      })
      .slice(0, 8);
  }, [catalog.products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = catalog.products.filter((p) => {
      if (selectedCat && String(p.categoryId) !== String(selectedCat)) return false;
      if (inStockOnly && !p.inStock) return false;
      if (dealsOnly && !(Number(p.mrp) > Number(p.sellingPrice))) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        productName(p).toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category?.name || '').toLowerCase().includes(q) ||
        categoryName(p.category).toLowerCase().includes(q) ||
        (p.brand?.name || '').toLowerCase().includes(q) ||
        brandName(p.brand).toLowerCase().includes(q)
      );
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => Number(a.sellingPrice) - Number(b.sellingPrice));
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => Number(b.sellingPrice) - Number(a.sellingPrice));
    }
    if (sortBy === 'savings') {
      return [...list].sort(
        (a, b) => Math.max(0, b.mrp - b.sellingPrice) - Math.max(0, a.mrp - a.sellingPrice)
      );
    }
    if (sortBy === 'name') {
      return [...list].sort((a, b) => productName(a).localeCompare(productName(b)));
    }
    return list;
  }, [catalog.products, search, selectedCat, inStockOnly, dealsOnly, sortBy, productName, categoryName, brandName]);

  const hasActiveFilters = Boolean(search.trim() || selectedCat || inStockOnly || dealsOnly || sortBy !== 'featured');

  const resetFilters = () => {
    setSearch('');
    setSelectedCat('');
    setInStockOnly(false);
    setDealsOnly(false);
    setSortBy('featured');
  };

  const scrollToCatalog = () => {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 space-y-5">
      <StorefrontHero
        store={catalog.store}
        freeThreshold={freeThreshold}
        storePhoneClean={storePhoneClean}
        totalProducts={catalog.products.length}
        inStockCount={inStockCount}
        categoriesCount={catalog.categories.length}
        topDeals={topDeals}
        cartQtyById={cartQtyById}
        onAddToCart={addToCart}
        onUpdateQty={updateQty}
        onOpenProduct={openProductOrPromptLogin}
        onBrowseDeals={() => {
          setDealsOnly(true);
          setSortBy('savings');
          scrollToCatalog();
        }}
        onScrollToCatalog={scrollToCatalog}
      />

      <div ref={catalogSectionRef} className="scroll-mt-20 space-y-4">
        <CategoryRail
          categories={catalog.categories}
          categoryCounts={categoryCounts}
          totalProducts={catalog.products.length}
          selectedCat={selectedCat}
          onSelectCat={setSelectedCat}
          inStockOnly={inStockOnly}
          onToggleInStockOnly={() => setInStockOnly((v) => !v)}
          dealsOnly={dealsOnly}
          onToggleDealsOnly={() => setDealsOnly((v) => !v)}
          sortBy={sortBy}
          onSortChange={setSortBy}
          filteredCount={filteredProducts.length}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
        />

        {loading ? (
          <MorphingInfinity className="size-24" containerClassName="min-h-[320px]" />
        ) : filteredProducts.length === 0 ? (
          <div className="erp-card p-10 text-center space-y-3">
            <PackageSearch className="h-9 w-9 mx-auto" style={{ color: 'var(--color-ink-muted)' }} />
            <div className="font-display font-bold text-base">{t('shop.noProductsTitle')}</div>
            <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--color-ink-muted)' }}>
              {t('shop.noProductsSub')}
            </p>
            {hasActiveFilters && (
              <Button size="sm" variant="secondary" onClick={resetFilters}>
                {t('shop.clearFilters')}
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
            {filteredProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                inCartQty={cartQtyById.get(p.id) || 0}
                isAuthenticated={isAuthenticated}
                onOpenProduct={openProductOrPromptLogin}
                onAddToCart={addToCart}
                onUpdateQty={updateQty}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
