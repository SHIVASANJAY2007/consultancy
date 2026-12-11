import { useEffect, useState } from 'react';
import { IndianRupee, MessageCircle, Printer } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatINR, formatDateIN, formatDateTimeIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

export function CreditPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', paymentMethod: 'CASH', notes: '' });
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [agingFilter, setAgingFilter] = useState('ALL'); // ALL | OVERDUE | 1-7D | 8-30D | 30D+

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get('/customers/credit/dashboard');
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

  const handlePay = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/customers/credit/payments', {
        customerId: payTarget.id,
        amount: Number(payForm.amount),
        paymentMethod: payForm.paymentMethod,
        notes: payForm.notes || null,
      });
      toast.success('Credit payment recorded');
      setPayTarget(null);
      setReceipt(res.data.data);
      loadData();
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
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{r.customerCode} · {r.phone}</div>
        </div>
      ),
    },
    { key: 'creditLimit', label: 'Credit Limit', align: 'right', mono: true, render: (r) => formatINR(r.creditLimit) },
    {
      key: 'outstandingBalance',
      label: 'Outstanding',
      align: 'right',
      mono: true,
      render: (r) => <span className="font-bold">{formatINR(r.outstandingBalance)}</span>,
    },
    {
      key: 'dueDate',
      label: 'Due & Aging',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={r.isOverdue ? 'danger' : 'warning'}>
            {r.dueDate ? formatDateIN(r.dueDate) : 'No due date'}
          </Badge>
          {r.isOverdue && (
            <Badge tone={r.agingBucket === '30D+' ? 'danger' : 'accent'}>
              {r.daysOverdue}d overdue ({r.agingBucket})
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="inline-flex gap-1.5">
          <a
            href={`https://wa.me/91${r.phone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
              `Vanakkam ${r.fullName}, gentle reminder from Sri Murugan Stores regarding your pending balance of ${formatINR(r.outstandingBalance)}.`
            )}`}
            target="_blank"
            rel="noreferrer"
          >
            <Button variant="ghost" size="sm" title="Send WhatsApp Reminder">
              <MessageCircle className="h-3.5 w-3.5" />
            </Button>
          </a>
          {hasPermission('credit.manage') && (
            <Button
              size="sm"
              onClick={() => {
                setPayTarget(r);
                setPayForm({ amount: String(r.outstandingBalance), paymentMethod: 'UPI', notes: '' });
              }}
            >
              <IndianRupee className="h-3.5 w-3.5" /> Collect
            </Button>
          )}
        </div>
      ),
    },
  ];

  const filteredDebtors = (data?.debtors || []).filter((d) => {
    if (agingFilter === 'ALL') return true;
    if (agingFilter === 'OVERDUE') return d.isOverdue;
    return d.agingBucket === agingFilter;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: 'Finance & Credit' }, { label: 'Collections & Credit' }]}
        title="Customer Collections & Credit Ledger"
        subtitle="Aging-prioritized receivables, WhatsApp payment reminders, partial/full settlements, and audit receipts."
      />

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="erp-card p-4">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Total Receivable</div>
            <div className="font-mono-num text-2xl font-bold mt-1" style={{ color: 'var(--color-warning)' }}>
              {formatINR(data.summary.totalOutstanding)}
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Overdue Amount</div>
            <div className="font-mono-num text-2xl font-bold mt-1" style={{ color: 'var(--color-danger)' }}>
              {formatINR(data.summary.overdueAmount || 0)}
            </div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Customers with Balance</div>
            <div className="font-mono-num text-2xl font-bold mt-1">{data.summary.activeDebtorsCount}</div>
          </div>
          <div className="erp-card p-4">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Overdue Accounts</div>
            <div className="font-mono-num text-2xl font-bold mt-1" style={{ color: 'var(--color-danger)' }}>
              {data.summary.overdueCount}
            </div>
          </div>
        </div>
      )}

      {/* Aging Priority Filter Strip */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'ALL', label: 'All Accounts' },
          { id: 'OVERDUE', label: 'Overdue Only' },
          { id: '1-7D', label: '1-7 Days' },
          { id: '8-30D', label: '8-30 Days' },
          { id: '30D+', label: '30+ Days Critical' },
        ].map((f) => {
          const active = agingFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setAgingFilter(f.id)}
              className="px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--color-active-bg)' : 'var(--color-surface)',
                color: active ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                borderColor: active ? 'var(--color-active-border)' : 'var(--color-border)',
              }}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <DataTable
        columns={columns}
        rows={filteredDebtors}
        loading={loading}
        emptyTitle="No matching credit accounts"
        emptyDescription="All customer credit accounts in this filter are settled."
      />

      <div className="erp-card p-4">
        <h2 className="text-sm font-semibold mb-3">Immutable Credit Ledger Log</h2>
        <div className="divide-y text-xs max-h-72 overflow-y-auto" style={{ borderColor: 'var(--color-border)' }}>
          {(data?.recentEntries || []).map((e) => (
            <div key={e.id} className="py-2 flex items-center justify-between gap-2">
              <div>
                <div className="font-medium">
                  {e.customer?.fullName} · <Badge tone={e.entryType === 'PAYMENT_RECEIVED' ? 'success' : 'warning'}>{e.entryType}</Badge>
                </div>
                <div style={{ color: 'var(--color-ink-muted)' }}>
                  {formatDateTimeIN(e.createdAt)} · {e.notes}
                </div>
              </div>
              <div className="text-right font-mono-num">
                <div style={{ color: Number(e.credit) > 0 ? 'var(--color-success)' : 'var(--color-danger)' }}>
                  {Number(e.credit) > 0 ? `-${formatINR(e.credit)}` : `+${formatINR(e.debit)}`}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>Bal: {formatINR(e.balanceAfter)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Collect Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Credit Payment — ${payTarget?.fullName || ''}`}
        subtitle={`Current Outstanding Balance: ${formatINR(payTarget?.outstandingBalance)}`}
        size="sm"
      >
        <form onSubmit={handlePay} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Amount Received (₹) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={payTarget?.outstandingBalance}
              required
              value={payForm.amount}
              onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Payment Mode</label>
            <select
              value={payForm.paymentMethod}
              onChange={(e) => setPayForm((f) => ({ ...f, paymentMethod: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="CARD">Card</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <input
              value={payForm.notes}
              onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Partial or full settlement"
              className="w-full rounded-md border px-3 py-2"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Credit Payment Receipt */}
      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title="Credit Payment Receipt" size="sm">
        {receipt && (
          <div className="space-y-3 text-xs">
            <div className="border rounded-md p-4 space-y-2" style={{ borderColor: 'var(--color-border)' }}>
              <img src="/SMS.png" alt="Sri Murugan Stores" className="h-10 w-10 mx-auto rounded-lg object-cover mb-2" />
              <div className="font-display font-bold text-sm text-center">Sri Murugan Stores</div>
              <div className="flex justify-between"><span>Receipt #:</span><strong className="font-mono-num">{receipt.entry.receiptNumber}</strong></div>
              <div className="flex justify-between"><span>Customer:</span><strong>{receipt.customer.fullName}</strong></div>
              <div className="flex justify-between"><span>Previous Balance:</span><span className="font-mono-num">{formatINR(receipt.previousBalance)}</span></div>
              <div className="flex justify-between" style={{ color: 'var(--color-success)' }}><span>Paid ({receipt.entry.paymentMethod}):</span><strong className="font-mono-num">-{formatINR(receipt.paidAmount)}</strong></div>
              <div className="flex justify-between border-t pt-2 font-bold text-sm" style={{ borderColor: 'var(--color-border)' }}>
                <span>Remaining Balance:</span><span className="font-mono-num">{formatINR(receipt.newBalance)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</Button>
              <Button onClick={() => setReceipt(null)}>Done</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
