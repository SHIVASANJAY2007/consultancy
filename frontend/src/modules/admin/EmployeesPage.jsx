import { useEffect, useState } from 'react';
import { Plus, Shield } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTimeIN } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { APP_DEFAULTS } from '../../config/constants';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

export function EmployeesPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState('staff'); // staff | audit | permissions
  const [employees, setEmployees] = useState([]);
  const [rolesData, setRolesData] = useState({ roles: [], permissions: [] });
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: '', email: '', phone: '', password: APP_DEFAULTS.demoStaffPassword, roleId: '', designation: '', department: 'Operations', salary: '',
  });
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [empRes, roleRes, logRes] = await Promise.all([
        api.get('/employees'),
        api.get('/employees/roles/all'),
        api.get('/employees/audit-logs'),
      ]);
      setEmployees(empRes.data.data || []);
      setRolesData(roleRes.data.data || { roles: [], permissions: [] });
      setAuditLogs(logRes.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/employees', {
        ...form,
        roleId: Number(form.roleId),
        salary: form.salary ? Number(form.salary) : null,
      });
      toast.success('Employee registered');
      setFormOpen(false);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (emp) => {
    try {
      await api.put(`/employees/${emp.id}`, {
        isActive: !emp.user.isActive,
        status: !emp.user.isActive ? 'ACTIVE' : 'INACTIVE',
      });
      toast.success('Employee status updated');
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const togglePermission = async (role, permCode) => {
    const has = role.permissionCodes.includes(permCode);
    const next = has
      ? role.permissionCodes.filter((c) => c !== permCode)
      : [...role.permissionCodes, permCode];
    try {
      const res = await api.put(`/employees/roles/${role.id}/permissions`, { permissionCodes: next });
      setRolesData(res.data.data);
      toast.success(`Updated permissions for ${role.displayName}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const staffColumns = [
    {
      key: 'employeeCode',
      label: 'Staff',
      render: (r) => (
        <div>
          <div className="font-medium">{r.user?.fullName}</div>
          <div className="font-mono-num text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
            {r.employeeCode} · {r.user?.email}
          </div>
        </div>
      ),
    },
    { key: 'designation', label: 'Role / Designation', render: (r) => <Badge tone="accent">{r.user?.role?.displayName}</Badge> },
    { key: 'phone', label: 'Phone', mono: true, render: (r) => r.user?.phone || '—' },
    { key: 'lastLogin', label: 'Last Login', mono: true, render: (r) => formatDateTimeIN(r.user?.lastLoginAt) },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <Badge tone={r.user?.isActive ? 'success' : 'danger'}>{r.user?.isActive ? 'ACTIVE' : 'INACTIVE'}</Badge>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) =>
        hasPermission('employees.manage') && r.user?.role?.name !== 'SUPER_ADMIN' && (
          <Button variant="secondary" size="sm" onClick={() => toggleActive(r)}>
            {r.user?.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        ),
    },
  ];

  const auditColumns = [
    { key: 'createdAt', label: 'Timestamp', mono: true, render: (r) => formatDateTimeIN(r.createdAt) },
    { key: 'user', label: 'User', render: (r) => r.user?.fullName || 'System' },
    { key: 'module', label: 'Module', render: (r) => <Badge tone="neutral">{r.module}</Badge> },
    { key: 'action', label: 'Action', render: (r) => <Badge tone="info">{r.action}</Badge> },
    { key: 'summary', label: 'Summary' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[{ label: 'Administration' }, { label: 'Employees & Audit' }]}
        title="Employees, Permissions & Audit Trail"
        subtitle="Manage store staff accounts, role-based access permissions, login history, and immutable activity logs."
        actions={
          hasPermission('employees.manage') && (
            <Button
              size="sm"
              onClick={() => {
                setForm({
                  fullName: '', email: '', phone: '', password: APP_DEFAULTS.demoStaffPassword,
                  roleId: rolesData.roles[2]?.id || rolesData.roles[0]?.id || '',
                  designation: '', department: 'Operations', salary: '',
                });
                setFormOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Add Employee
            </Button>
          )
        }
      />

      <div className="flex gap-1.5">
        {[
          { id: 'staff', label: 'Staff Directory' },
          { id: 'audit', label: 'Activity & Audit Logs' },
          { id: 'permissions', label: 'Role Permissions' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className="px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tab === t.id ? 'var(--color-active-bg)' : 'var(--color-surface)',
              color: tab === t.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
              borderColor: tab === t.id ? 'var(--color-active-border)' : 'var(--color-border)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'staff' && <DataTable columns={staffColumns} rows={employees} loading={loading} />}
      {tab === 'audit' && <DataTable columns={auditColumns} rows={auditLogs} loading={loading} />}
      {tab === 'permissions' && (
        <div className="erp-card overflow-x-auto p-4">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b" style={{ borderColor: 'var(--color-border)' }}>
                <th className="py-2 pr-4">Permission</th>
                {rolesData.roles.map((role) => (
                  <th key={role.id} className="py-2 px-3 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1"><Shield className="h-3 w-3" /> {role.displayName}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
              {rolesData.permissions.map((perm) => (
                <tr key={perm.id}>
                  <td className="py-2 pr-4">
                    <div className="font-medium">{perm.code}</div>
                    <div style={{ color: 'var(--color-ink-muted)' }}>{perm.description}</div>
                  </td>
                  {rolesData.roles.map((role) => {
                    const checked = role.name === 'SUPER_ADMIN' || role.permissionCodes.includes(perm.code);
                    return (
                      <td key={role.id} className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={role.name === 'SUPER_ADMIN' || !hasPermission('settings.manage')}
                          onChange={() => togglePermission(role, perm.code)}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Register Store Employee" size="md">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Full Name *</label>
            <input required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email *</label>
            <input type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Phone</label>
            <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Assigned Role *</label>
            <select required value={form.roleId} onChange={(e) => setForm((f) => ({ ...f, roleId: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }}>
              {rolesData.roles.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Initial Password *</label>
            <input type="password" required minLength={6} value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="w-full rounded-md border px-3 py-2" style={{ borderColor: 'var(--color-border-strong)' }} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
