import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Download, Plus } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { formatINR, formatDateIN } from '../../utils/formatters';
import { exportRowsToCsv, exportRowsToExcel, exportTableToPdf } from '../../utils/exportUtils';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

export function AnalyticsPage({ embedded = false }) {
  const toast = useToast();
  const [preset, setPreset] = useState('last30');
  const [customDates, setCustomDates] = useState({ startDate: '', endDate: '' });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeReportTab, setActiveReportTab] = useState('productSales');

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expForm, setExpForm] = useState({ category: 'OTHER', description: '', amount: '', paymentMode: 'CASH' });
  const [savingExp, setSavingExp] = useState(false);

  const loadReport = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ preset });
      if (preset === 'custom') {
        if (customDates.startDate) params.set('startDate', customDates.startDate);
        if (customDates.endDate) params.set('endDate', customDates.endDate);
      }
      const res = await api.get(`/analytics/reports?${params.toString()}`);
      setReport(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [preset]);

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    setSavingExp(true);
    try {
      await api.post('/expenses', { ...expForm, amount: Number(expForm.amount) });
      toast.success('Expense recorded');
      setExpenseOpen(false);
      setExpForm({ category: 'OTHER', description: '', amount: '', paymentMode: 'CASH' });
      loadReport();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingExp(false);
    }
  };

  const exportCurrentTab = (format) => {
    if (!report) return;
    let rows = [];
    let title = 'SmartMart Report';

    if (activeReportTab === 'productSales') {
      title = 'Product-wise Sales Report';
      rows = report.productSales.map((p) => ({
        SKU: p.sku,
        Product: p.name,
        Category: p.category,
        QtySold: p.quantitySold,
        RevenueINR: p.revenue,
        COGS_INR: p.cogs,
        GrossProfitINR: p.grossProfit,
      }));
    } else if (activeReportTab === 'inventoryValuation') {
      title = 'Inventory Valuation Report';
      rows = report.inventoryValuation.map((i) => ({
        SKU: i.sku,
        Product: i.name,
        Stock: i.availableStock,
        CostValueINR: i.costValue,
        RetailValueINR: i.retailValue,
      }));
    } else if (activeReportTab === 'lowStock') {
      title = 'Low Stock Report';
      rows = report.lowStockReport;
    } else if (activeReportTab === 'suppliers') {
      title = 'Supplier Payment Report';
      rows = report.supplierPaymentReport;
    } else if (activeReportTab === 'customers') {
      title = 'Customer Spending & Credit Report';
      rows = report.customerReport;
    } else if (activeReportTab === 'expenses') {
      title = 'Store Expenses Report';
      rows = report.expenses.map((e) => ({
        Date: formatDateIN(e.expenseDate),
        Category: e.category,
        Description: e.description,
        Mode: e.paymentMode,
        AmountINR: Number(e.amount),
      }));
    }

    if (!rows.length) {
      toast.error('No rows to export for this tab.');
      return;
    }

    if (format === 'csv') exportRowsToCsv(`smartmart-${activeReportTab}`, rows);
    if (format === 'excel') exportRowsToExcel(`smartmart-${activeReportTab}`, activeReportTab, rows);
    if (format === 'pdf') {
      const cols = Object.keys(rows[0]);
      exportTableToPdf(
        `smartmart-${activeReportTab}`,
        title,
        cols,
        rows.map((r) => cols.map((c) => String(r[c] ?? '')))
      );
    }
  };

  const summary = report?.financialSummary;

  return (
    <div className="space-y-5">
      {!embedded ? (
        <PageHeader
          breadcrumbs={[{ label: 'Intelligence' }, { label: 'Analytics & Reports' }]}
          title="Analytics & Business Intelligence"
          subtitle="Distinguishes Gross Revenue, COGS, Gross Profit, Operating Expenses, and Net Profit."
          actions={
            <>
              <Button variant="secondary" size="sm" onClick={() => setExpenseOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Record Expense
              </Button>
              <Button variant="secondary" size="sm" onClick={() => exportCurrentTab('csv')}>
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button variant="secondary" size="sm" onClick={() => exportCurrentTab('excel')}>
                <Download className="h-3.5 w-3.5" /> Excel
              </Button>
              <Button size="sm" onClick={() => exportCurrentTab('pdf')}>
                <Download className="h-3.5 w-3.5" /> PDF
              </Button>
            </>
          }
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            Gross Revenue, COGS, Gross Profit, Operating Expenses, and Net Profit.
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setExpenseOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Record Expense
            </Button>
            <Button variant="secondary" size="sm" onClick={() => exportCurrentTab('csv')}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => exportCurrentTab('excel')}>
              <Download className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button size="sm" onClick={() => exportCurrentTab('pdf')}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
          </div>
        </div>
      )}

      {/* Date Range Filters */}
      <div className="erp-card p-3 flex flex-wrap items-center gap-2">
        {[
          { id: 'today', label: 'Today' },
          { id: 'yesterday', label: 'Yesterday' },
          { id: 'last7', label: 'Last 7 Days' },
          { id: 'last30', label: 'Last 30 Days' },
          { id: 'thisMonth', label: 'This Month' },
          { id: 'prevMonth', label: 'Previous Month' },
          { id: 'thisYear', label: 'Annual (YTD)' },
          { id: 'custom', label: 'Custom Range' },
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPreset(p.id)}
            className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: preset === p.id ? 'var(--color-active-bg)' : 'var(--color-surface)',
              color: preset === p.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              borderColor: preset === p.id ? 'var(--color-active-border)' : 'var(--color-border)',
            }}
          >
            {p.label}
          </button>
        ))}

        {preset === 'custom' && (
          <div className="flex items-center gap-2 ml-auto">
            <input
              type="date"
              value={customDates.startDate}
              onChange={(e) => setCustomDates((d) => ({ ...d, startDate: e.target.value }))}
              className="rounded border px-2 py-1 text-xs"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
            <input
              type="date"
              value={customDates.endDate}
              onChange={(e) => setCustomDates((d) => ({ ...d, endDate: e.target.value }))}
              className="rounded border px-2 py-1 text-xs"
              style={{ borderColor: 'var(--color-border-strong)' }}
            />
            <Button size="sm" onClick={loadReport}>Apply</Button>
          </div>
        )}
      </div>

      {/* Explicit P&L Separation Cards */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Gross Revenue (Incl. GST)</div>
            <div className="font-mono-num text-lg font-bold mt-1">{formatINR(summary.grossRevenue)}</div>
            <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>{summary.transactionCount} bills</div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Net Sales (Excl. Tax)</div>
            <div className="font-mono-num text-lg font-bold mt-1">{formatINR(summary.netRevenueExclTax)}</div>
            <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>GST: {formatINR(summary.totalTaxCollected)}</div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Cost of Goods (COGS)</div>
            <div className="font-mono-num text-lg font-bold mt-1">{formatINR(summary.cogs)}</div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Gross Profit</div>
            <div className="font-mono-num text-lg font-bold mt-1" style={{ color: 'var(--color-success)' }}>
              {formatINR(summary.grossProfit)}
            </div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Operating Expenses</div>
            <div className="font-mono-num text-lg font-bold mt-1" style={{ color: 'var(--color-warning)' }}>
              {formatINR(summary.totalExpenses)}
            </div>
          </div>
          <div className="erp-card p-3.5">
            <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>Net Profit</div>
            <div
              className="font-mono-num text-lg font-bold mt-1"
              style={{ color: summary.netProfit >= 0 ? 'var(--color-success)' : 'var(--color-danger)' }}
            >
              {formatINR(summary.netProfit)}
            </div>
          </div>
        </div>
      )}

      {/* Charts */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="erp-card p-5 min-w-0">
            <h2 className="text-sm font-semibold mb-3">Revenue vs Gross Profit Trend</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#1e4b9e" strokeWidth={2} />
                  <Line type="monotone" dataKey="grossProfit" name="Gross Profit" stroke="#0f766e" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="erp-card p-5 min-w-0">
            <h2 className="text-sm font-semibold mb-3">Category Performance</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.categorySales}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatINR(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#1e4b9e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="grossProfit" name="Gross Profit" fill="#0f766e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Tabbed BI Tables */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'productSales', label: 'Product Sales' },
          { id: 'slowMoving', label: 'Slow-Moving SKUs' },
          { id: 'inventoryValuation', label: 'Inventory Valuation' },
          { id: 'lowStock', label: 'Low Stock' },
          { id: 'suppliers', label: 'Supplier Payments' },
          { id: 'customers', label: 'Customer Spending & Credit' },
          { id: 'expenses', label: 'Expenses' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveReportTab(t.id)}
            className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: activeReportTab === t.id ? 'var(--color-active-bg)' : 'var(--color-surface)',
              color: activeReportTab === t.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              borderColor: activeReportTab === t.id ? 'var(--color-active-border)' : 'var(--color-border)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeReportTab === 'productSales' && (
        <DataTable
          loading={loading}
          rows={report?.productSales || []}
          keyField="productId"
          columns={[
            { key: 'sku', label: 'SKU', mono: true },
            { key: 'name', label: 'Product' },
            { key: 'category', label: 'Category' },
            { key: 'quantitySold', label: 'Qty Sold', align: 'right', mono: true },
            { key: 'revenue', label: 'Revenue', align: 'right', mono: true, render: (r) => formatINR(r.revenue) },
            { key: 'cogs', label: 'COGS', align: 'right', mono: true, render: (r) => formatINR(r.cogs) },
            { key: 'grossProfit', label: 'Gross Profit', align: 'right', mono: true, render: (r) => formatINR(r.grossProfit) },
          ]}
        />
      )}

      {activeReportTab === 'slowMoving' && (
        <DataTable
          loading={loading}
          rows={report?.slowMovingProducts || []}
          keyField="productId"
          columns={[
            { key: 'sku', label: 'SKU', mono: true },
            { key: 'name', label: 'Product' },
            { key: 'availableStock', label: 'On Hand', align: 'right', mono: true },
            { key: 'quantitySold', label: 'Sold in Period', align: 'right', mono: true },
          ]}
        />
      )}

      {activeReportTab === 'inventoryValuation' && (
        <DataTable
          loading={loading}
          rows={report?.inventoryValuation || []}
          keyField="productId"
          columns={[
            { key: 'sku', label: 'SKU', mono: true },
            { key: 'name', label: 'Product' },
            { key: 'availableStock', label: 'Stock', align: 'right', mono: true },
            { key: 'costValue', label: 'Cost Value', align: 'right', mono: true, render: (r) => formatINR(r.costValue) },
            { key: 'retailValue', label: 'Retail Value', align: 'right', mono: true, render: (r) => formatINR(r.retailValue) },
          ]}
        />
      )}

      {activeReportTab === 'lowStock' && (
        <DataTable
          loading={loading}
          rows={report?.lowStockReport || []}
          keyField="productId"
          columns={[
            { key: 'sku', label: 'SKU', mono: true },
            { key: 'name', label: 'Product' },
            { key: 'availableStock', label: 'Available', align: 'right', mono: true },
            { key: 'minStockLevel', label: 'Min Level', align: 'right', mono: true },
          ]}
        />
      )}

      {activeReportTab === 'suppliers' && (
        <DataTable
          loading={loading}
          rows={report?.supplierPaymentReport || []}
          keyField="supplierId"
          columns={[
            { key: 'businessName', label: 'Supplier' },
            { key: 'totalPurchased', label: 'Purchased', align: 'right', mono: true, render: (r) => formatINR(r.totalPurchased) },
            { key: 'totalPaid', label: 'Paid', align: 'right', mono: true, render: (r) => formatINR(r.totalPaid) },
            { key: 'outstanding', label: 'Payable', align: 'right', mono: true, render: (r) => formatINR(r.outstanding) },
          ]}
        />
      )}

      {activeReportTab === 'customers' && (
        <DataTable
          loading={loading}
          rows={report?.customerReport || []}
          keyField="customerId"
          columns={[
            { key: 'fullName', label: 'Customer' },
            { key: 'phone', label: 'Phone', mono: true },
            { key: 'totalOrders', label: 'Orders', align: 'right', mono: true },
            { key: 'totalSpending', label: 'Total Spend', align: 'right', mono: true, render: (r) => formatINR(r.totalSpending) },
            { key: 'outstandingCredit', label: 'Credit Due', align: 'right', mono: true, render: (r) => formatINR(r.outstandingCredit) },
          ]}
        />
      )}

      {activeReportTab === 'expenses' && (
        <DataTable
          loading={loading}
          rows={report?.expenses || []}
          columns={[
            { key: 'expenseDate', label: 'Date', mono: true, render: (r) => formatDateIN(r.expenseDate) },
            { key: 'category', label: 'Category' },
            { key: 'description', label: 'Description' },
            { key: 'paymentMode', label: 'Mode' },
            { key: 'amount', label: 'Amount', align: 'right', mono: true, render: (r) => formatINR(r.amount) },
          ]}
        />
      )}

      <Modal open={expenseOpen} onClose={() => setExpenseOpen(false)} title="Record Operating Expense" size="sm">
        <form onSubmit={handleSaveExpense} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Category</label>
            <select value={expForm.category} onChange={(e) => setExpForm((f) => ({ ...f, category: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }}>
              {['RENT', 'ELECTRICITY', 'SALARIES', 'TRANSPORT', 'MAINTENANCE', 'PACKAGING', 'OTHER'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description *</label>
            <input required value={expForm.description} onChange={(e) => setExpForm((f) => ({ ...f, description: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Amount (₹) *</label>
            <input type="number" step="0.01" min="1" required value={expForm.amount} onChange={(e) => setExpForm((f) => ({ ...f, amount: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setExpenseOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingExp}>Save Expense</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
