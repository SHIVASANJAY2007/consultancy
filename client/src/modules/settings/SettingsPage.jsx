import { useEffect, useState } from 'react';
import { Save, Download, RotateCcw, Upload } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { LanguageToggle } from '../../components/ui/LanguageToggle';

export function SettingsPage() {
  const toast = useToast();
  const { t } = useLanguage();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await api.get('/settings');
      setForm(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/settings', form);
      setForm(res.data.data);
      toast.success('Store settings saved');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleBackup = async () => {
    try {
      const res = await api.get('/settings/backup', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartmart-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Backup downloaded');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      await api.post('/settings/restore', json);
      toast.success('Store settings restored from backup');
      loadSettings();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Invalid backup JSON file'));
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.post('/settings/reset-demo');
      toast.success('Demo dataset reset cleanly (business records preserved)');
      setResetConfirmOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  if (loading || !form) return <div className="erp-card p-8 text-sm">Loading store configuration...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: 'Administration' }, { label: 'Settings' }]}
        title="Store Settings & System Maintenance"
        subtitle="Configure Indian GST details, invoice numbering, loyalty conversion rules, thresholds, and backups."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={handleBackup}>
              <Download className="h-3.5 w-3.5" /> Export Backup
            </Button>
            <label className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer" style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}>
              <Upload className="h-3.5 w-3.5" /> Restore Config
              <input type="file" accept=".json" className="hidden" onChange={handleRestoreFile} />
            </label>
            <Button variant="danger" size="sm" onClick={() => setResetConfirmOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
          </>
        }
      />

      <div className="erp-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm font-semibold">{t('settings.languageSection')}</div>
          <div className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            {t('settings.languageHint')}
          </div>
        </div>
        <LanguageToggle />
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm">
        <div className="erp-card p-5 space-y-3.5">
          <h2 className="text-base font-semibold border-b pb-2" style={{ borderColor: 'var(--color-border)' }}>
            Store Identity & GST Invoice
          </h2>
          <div>
            <label className="block text-xs font-medium mb-1">Store Name</label>
            <input value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">GSTIN</label>
              <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Invoice Prefix</label>
              <input value={form.invoicePrefix} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Next Invoice #</label>
              <input type="number" value={form.nextInvoiceNumber} onChange={(e) => setForm({ ...form, nextInvoiceNumber: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Operating Hours</label>
            <input value={form.operatingHours} onChange={(e) => setForm({ ...form, operatingHours: e.target.value })} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
        </div>

        <div className="erp-card p-5 space-y-3.5">
          <h2 className="text-base font-semibold border-b pb-2" style={{ borderColor: 'var(--color-border)' }}>
            Loyalty, Alert Thresholds & Delivery
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Pts per ₹100</label>
              <input type="number" value={form.loyaltyPointsPer100} onChange={(e) => setForm({ ...form, loyaltyPointsPer100: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">1 Point = ₹</label>
              <input type="number" step="0.1" value={form.loyaltyPointValueInr} onChange={(e) => setForm({ ...form, loyaltyPointValueInr: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Min Redeem Pts</label>
              <input type="number" value={form.loyaltyMinRedeemPoints} onChange={(e) => setForm({ ...form, loyaltyMinRedeemPoints: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Default Low Stock Threshold</label>
              <input type="number" value={form.lowStockDefault} onChange={(e) => setForm({ ...form, lowStockDefault: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Expiry Alert Horizon (Days)</label>
              <input type="number" value={form.expiryAlertDays} onChange={(e) => setForm({ ...form, expiryAlertDays: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Online Delivery Fee (₹)</label>
              <input type="number" value={form.deliveryFee} onChange={(e) => setForm({ ...form, deliveryFee: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Free Delivery Above (₹)</label>
              <input type="number" value={form.freeDeliveryThreshold} onChange={(e) => setForm({ ...form, freeDeliveryThreshold: e.target.value })} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
            </div>
          </div>
          <div className="pt-3 flex justify-end">
            <Button type="submit" loading={saving}><Save className="h-4 w-4" /> Save Configuration</Button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
        title="Reset Demo Data"
        message="This will wipe and re-seed all demonstration products, batches, sample sales, and demo customers while keeping non-demo live records intact. Continue?"
        confirmLabel="Reset Demo Dataset"
        loading={resetting}
      />
    </div>
  );
}
