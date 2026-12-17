import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { formatINR, formatDateIN, formatDateTimeIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export function ProductDetailPage() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await api.get(`/products/${id}`);
        setProduct(res.data.data);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) return <div className="erp-card p-8 text-sm">Loading product details...</div>;
  if (error) return <div className="erp-card p-8 text-sm" style={{ color: 'var(--color-danger)' }}>{error}</div>;
  if (!product) return null;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: 'Products', to: '/products' }, { label: product.sku }]}
        title={product.name}
        subtitle={`${product.category?.name || ''} · ${product.brand?.name || 'House Brand'} · Barcode: ${product.barcode || 'Unassigned'} · Position: ${product.position || 'Not assigned'}`}
        actions={
          <Link to="/products">
            <Button variant="secondary" size="sm"><ArrowLeft className="h-3.5 w-3.5" /> Back to Catalog</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Available Stock</div>
          <div className="font-mono-num text-xl font-bold mt-1">{product.availableStock} {product.unit?.shortCode}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Stock Position</div>
          <div className="text-lg font-bold mt-1">{product.position || '—'}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Purchase Cost</div>
          <div className="font-mono-num text-xl font-bold mt-1">{formatINR(product.purchasePrice)}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Selling Price</div>
          <div className="font-mono-num text-xl font-bold mt-1">{formatINR(product.sellingPrice)}</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>MRP / GST</div>
          <div className="font-mono-num text-xl font-bold mt-1">{formatINR(product.mrp)} · {product.taxRate}%</div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Reserved / Expired</div>
          <div className="font-mono-num text-xl font-bold mt-1">{product.reservedStock} / {product.expiredStock}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="erp-card p-4">
          <h2 className="text-sm font-semibold mb-3">Batch Inventory (FEFO Order)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}>
                  <th className="py-2">Batch #</th>
                  <th className="py-2">Location</th>
                  <th className="py-2">Expiry</th>
                  <th className="py-2 text-right">Avail</th>
                  <th className="py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
                {product.batches.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 font-mono-num">{b.batchNumber}</td>
                    <td className="py-2">{b.location}</td>
                    <td className="py-2 font-mono-num">{formatDateIN(b.expiryDate)}</td>
                    <td className="py-2 text-right font-mono-num">{Number(b.availableQty)}</td>
                    <td className="py-2 text-right"><Badge tone={b.status === 'ACTIVE' ? 'success' : 'neutral'}>{b.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="erp-card p-4">
          <h2 className="text-sm font-semibold mb-3">Stock Movement History</h2>
          <div className="divide-y text-xs max-h-80 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
            {product.inventoryTransactions.map((t) => (
              <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium">{t.type} · {t.reason || t.referenceType}</div>
                  <div style={{ color: 'var(--color-ink-muted)' }}>
                    {formatDateTimeIN(t.createdAt)} · {t.createdBy?.fullName || 'System'}
                  </div>
                </div>
                <div className="text-right font-mono-num">
                  <div style={{ color: Number(t.quantityChange) >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                    {Number(t.quantityChange) >= 0 ? `+${Number(t.quantityChange)}` : Number(t.quantityChange)}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>Bal: {Number(t.balanceAfter)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
