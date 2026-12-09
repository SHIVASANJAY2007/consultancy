import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Eye, Edit2 } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatINR, formatDateIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

export function CustomersPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [customers, setCustomers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(searchParams.get('new') === '1');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', creditLimit: 5000, enrollLoyalty: true });
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState(null);

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/customers?page=${page}&limit=20&search=${encodeURIComponent(search)}`);
      setCustomers(res.data.data || []);
      setMeta(res.data.meta);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [page, search]);

  const openDetails = async (id) => {
    try {
      const res = await api.get(`/customers/${id}`);
      setDetail(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  useEffect(() => {
    const idParam = searchParams.get('id');
    if (idParam) openDetails(idParam);
  }, [searchParams]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/customers/${editing.id}`, { ...form, creditLimit: Number(form.creditLimit) });
        toast.success('Customer updated');
      } else {
        await api.post('/customers', { ...form, creditLimit: Number(form.creditLimit) });
        toast.success('Customer registered');
      }
      setFormOpen(false);
      setSearchParams({});
      loadCustomers();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'fullName',
      label: 'Customer',
      render: (r) => (
        <div>
          <div className="font-medium">{r.fullName}</div>
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {r.customerCode} · {r.phone}
          </div>
        </div>
      ),
    },
    {
      key: 'loyalty',
      label: 'Membership',
      render: (r) =>
        r.loyalty ? (
          <Badge tone="accent">{r.loyalty.tier} · {r.loyalty.pointsBalance} pts</Badge>
        ) : (
          <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Not enrolled</span>
        ),
    },
    { key: 'purchaseCount', label: 'Orders', align: 'right', mono: true },
    { key: 'totalSpending', label: 'Total Spend', align: 'right', mono: true, render: (r) => formatINR(r.totalSpending) },
    {
      key: 'outstandingCredit',
      label: 'Credit Due',
      align: 'right',
      render: (r) => (
        <Badge tone={r.outstandingCredit > 0 ? 'warning' : 'neutral'}>
          {formatINR(r.outstandingCredit)}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => openDetails(r.id)}>
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {hasPermission('customers.write') && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditing(r);
                setForm({ fullName: r.fullName, phone: r.phone, email: r.email || '', creditLimit: r.creditLimit, enrollLoyalty: true });
                setFormOpen(true);
              }}
            >
              <Edit2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: 'Customers' }, { label: 'Directory' }]}
        title="Customer Directory"
        subtitle="Manage customer profiles, credit limits, purchase histories, and loyalty tiers."
        actions={
          hasPermission('customers.write') && (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setForm({ fullName: '', phone: '', email: '', creditLimit: 5000, enrollLoyalty: true });
                setFormOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add Customer
            </Button>
          )
        }
      />

      <div className="erp-card p-3">
        <input
          type="search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search customer by name, phone, code, or email..."
          className="w-full max-w-md rounded-md border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--color-border-strong)' }}
        />
      </div>

      <DataTable
        columns={columns}
        rows={customers}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
      />

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Customer' : 'Register Customer'} size="sm">
        <form onSubmit={handleSave} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name *</label>
            <input required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Phone Number *</label>
            <input required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Credit Limit (₹)</label>
            <input type="number" min="0" value={form.creditLimit} onChange={(e) => setForm((f) => ({ ...f, creditLimit: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          {!editing && (
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.enrollLoyalty} onChange={(e) => setForm((f) => ({ ...f, enrollLoyalty: e.target.checked }))} />
              Enroll in SmartMart Loyalty Membership
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Customer</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.fullName || ''}
        subtitle={`${detail?.customerCode} · ${detail?.phone}`}
        size="lg"
      >
        {detail && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Total Spend</div>
                <div className="font-mono-num text-base font-bold">{formatINR(detail.totalSpending)}</div>
              </div>
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Purchases</div>
                <div className="font-mono-num text-base font-bold">{detail.purchaseCount}</div>
              </div>
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Credit Due</div>
                <div className="font-mono-num text-base font-bold" style={{ color: 'var(--color-warning)' }}>
                  {formatINR(detail.outstandingCredit)}
                </div>
              </div>
              <div className="erp-card-subtle p-3">
                <div style={{ color: 'var(--color-ink-muted)' }}>Loyalty Points</div>
                <div className="font-mono-num text-base font-bold">{detail.loyaltyAccount?.pointsBalance || 0} pts</div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h3 className="font-semibold mb-2">Recent Invoices</h3>
                <div className="border rounded-md divide-y max-h-60 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
                  {detail.sales.length === 0 ? (
                    <p className="p-4 text-center" style={{ color: 'var(--color-ink-muted)' }}>No purchases yet.</p>
                  ) : (
                    detail.sales.map((s) => (
                      <div key={s.id} className="p-2.5 flex justify-between">
                        <div>
                          <div className="font-mono-num font-medium">{s.invoiceNumber}</div>
                          <div style={{ color: 'var(--color-ink-muted)' }}>{formatDateIN(s.createdAt)} · {s.status}</div>
                        </div>
                        <div className="font-mono-num font-semibold">{formatINR(s.totalAmount)}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-semibold mb-2">Credit Ledger History</h3>
                <div className="border rounded-md divide-y max-h-60 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
                  {detail.ledgerEntries.length === 0 ? (
                    <p className="p-4 text-center" style={{ color: 'var(--color-ink-muted)' }}>No credit entries.</p>
                  ) : (
                    detail.ledgerEntries.map((l) => (
                      <div key={l.id} className="p-2.5 flex justify-between">
                        <div>
                          <div className="font-medium">{l.entryType}</div>
                          <div style={{ color: 'var(--color-ink-muted)' }}>{formatDateIN(l.createdAt)} · {l.notes}</div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div style={{ color: Number(l.credit) > 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                            {Number(l.credit) > 0 ? `-${formatINR(l.credit)}` : `+${formatINR(l.debit)}`}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>Bal {formatINR(l.balanceAfter)}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
