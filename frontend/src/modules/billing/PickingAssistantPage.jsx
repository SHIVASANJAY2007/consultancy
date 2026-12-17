import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, PackageCheck } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { SmsPickingPanel } from './SmsPickingPanel';

export function PickingAssistantPage({ embedded = false }) {
  const { saleId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [sessions, setSessions] = useState([]);
  const [recentSales, setRecentSales] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [sessRes, salesRes] = await Promise.all([
        api.get('/picking/sessions'),
        api.get('/pos/sales?limit=15'),
      ]);
      const sessList = sessRes.data.data || [];
      setSessions(sessList);
      setRecentSales((salesRes.data.data || []).filter((s) => s.status !== 'CANCELLED'));

      if (saleId) {
        const res = await api.post(`/picking/sessions/from-sale/${saleId}`);
        setActiveSession(res.data.data);
      } else if (sessList.length > 0) {
        const inProg = sessList.find((s) => s.status === 'IN_PROGRESS') || sessList[0];
        setActiveSession(inProg);
      } else {
        setActiveSession(null);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load SMS Picking Assistant'));
    } finally {
      setLoading(false);
    }
  }, [saleId, toast]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const startPickingForSale = async (targetSaleId) => {
    const existing = sessions.find((ps) => Number(ps.saleId) === Number(targetSaleId));
    if (existing) {
      setActiveSession(existing);
      if (saleId) navigate(`/picking/${targetSaleId}`);
      return;
    }
    try {
      const res = await api.post(`/picking/sessions/from-sale/${targetSaleId}`);
      setActiveSession(res.data.data);
      if (saleId) navigate(`/picking/${targetSaleId}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-3">
      {!embedded && (
        <PageHeader
          breadcrumbs={[{ label: 'Billing', to: '/billing' }, { label: 'SMS Voice Picking' }]}
          title="SMS Voice-Guided Picking"
          subtitle="Hands-free product collection from store racks in English, Tamil, and Tanglish."
          actions={
            <Link to="/billing">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Billing
              </Button>
            </Link>
          }
        />
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold">Invoice:</span>
        <select
          value={activeSession?.saleId || ''}
          onChange={(e) => {
            if (e.target.value) startPickingForSale(Number(e.target.value));
          }}
          className="rounded-lg border px-3 py-1.5"
          style={{ borderColor: 'var(--color-border-strong)', backgroundColor: 'var(--color-surface)' }}
        >
          <option value="">Select an invoice...</option>
          {recentSales.map((s) => {
            const existing = sessions.find((ps) => Number(ps.saleId) === Number(s.id));
            return (
              <option key={s.id} value={s.id}>
                {s.invoiceNumber} · {s.customer?.fullName || 'Walk-in'} ({existing ? existing.status.replace(/_/g, ' ') : 'Start Picking'})
              </option>
            );
          })}
        </select>
      </div>

      {loading ? (
        <div className="erp-card p-8 text-sm">Loading SMS Picking Assistant...</div>
      ) : activeSession ? (
        <SmsPickingPanel
          session={activeSession}
          onSessionUpdated={(updated) => {
            setActiveSession(updated);
            setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
          }}
        />
      ) : (
        <div className="erp-card p-8 text-center space-y-2">
          <PackageCheck className="h-8 w-8 mx-auto opacity-40" />
          <div className="text-sm font-semibold">No active picking session</div>
          <p className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
            Complete a bill in Quick POS or choose an invoice above to start guided picking.
          </p>
        </div>
      )}
    </div>
  );
}
