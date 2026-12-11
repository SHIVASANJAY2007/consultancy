import { useEffect, useState } from 'react';
import { Award, PlusCircle } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatINR, formatDateTimeIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

export function LoyaltyPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ customerId: '', points: 50, description: 'Festival bonus points' });
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/customers/loyalty/overview');
      setData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAdjust = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/customers/loyalty/adjust', {
        customerId: Number(form.customerId),
        points: Number(form.points),
        description: form.description,
      });
      toast.success('Loyalty points updated');
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { key: 'membershipNo', label: 'Member #', mono: true },
    {
      key: 'customer',
      label: 'Customer',
      render: (r) => (
        <div>
          <div className="font-medium">{r.customer?.fullName}</div>
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{r.customer?.phone}</div>
        </div>
      ),
    },
    {
      key: 'tier',
      label: 'Tier',
      render: (r) => (
        <Badge tone={r.tier === 'PLATINUM' ? 'accent' : r.tier === 'GOLD' ? 'warning' : r.tier === 'SILVER' ? 'info' : 'neutral'}>
          {r.tier}
        </Badge>
      ),
    },
    { key: 'pointsBalance', label: 'Active Points', align: 'right', mono: true },
    { key: 'lifetimePoints', label: 'Lifetime Points', align: 'right', mono: true },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: 'Customers' }, { label: 'Loyalty & Membership' }]}
        title="Loyalty & Membership Program"
        subtitle={
          data
            ? `Earn ${data.config.pointsPer100} pts per ₹100 · 1 pt = ${formatINR(data.config.pointValueInr)} · Min redeem ${data.config.minRedeemPoints} pts`
            : 'Configurable customer rewards and tier progression'
        }
        actions={
          hasPermission('loyalty.manage') && (
            <Button
              size="sm"
              onClick={() => {
                setForm({ customerId: data?.accounts?.[0]?.customerId || '', points: 50, description: '' });
                setModalOpen(true);
              }}
            >
              <PlusCircle className="h-3.5 w-3.5" /> Bonus / Adjust Points
            </Button>
          )
        }
      />

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Total Members</div>
            <div className="font-mono-num text-xl font-bold mt-1">{data.summary.totalMembers}</div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Active Points Pool</div>
            <div className="font-mono-num text-xl font-bold mt-1">{data.summary.totalActivePoints}</div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Bronze / Silver</div>
            <div className="font-mono-num text-xl font-bold mt-1">
              {data.summary.tierBreakdown.BRONZE} / {data.summary.tierBreakdown.SILVER}
            </div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Gold Members</div>
            <div className="font-mono-num text-xl font-bold mt-1">{data.summary.tierBreakdown.GOLD}</div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Platinum Members</div>
            <div className="font-mono-num text-xl font-bold mt-1">{data.summary.tierBreakdown.PLATINUM}</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7">
          <DataTable columns={columns} rows={data?.accounts || []} loading={loading} />
        </div>

        <div className="xl:col-span-5 erp-card p-4">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Award className="h-4 w-4" style={{ color: 'var(--color-accent-text)' }} /> Recent Loyalty Activity
          </h2>
          <div className="divide-y text-xs max-h-[500px] overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
            {(data?.recentTransactions || []).map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium">{t.loyaltyAccount?.customer?.fullName}</div>
                  <div style={{ color: 'var(--color-ink-muted)' }}>
                    {t.description || t.type} · {formatDateTimeIN(t.createdAt)}
                  </div>
                </div>
                <Badge tone={t.points >= 0 ? 'success' : 'warning'}>
                  {t.points >= 0 ? `+${t.points}` : t.points} pts
                </Badge>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Adjust Loyalty Points" size="sm">
        <form onSubmit={handleAdjust} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Member *</label>
            <select
              required
              value={form.customerId}
              onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              {(data?.accounts || []).map((a) => (
                <option key={a.customerId} value={a.customerId}>
                  {a.customer?.fullName} ({a.pointsBalance} pts)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Points (+ add / - deduct) *</label>
            <input
              type="number"
              required
              value={form.points}
              onChange={(e) => setForm((f) => ({ ...f, points: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reason *</label>
            <input
              required
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Update Points</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
