import { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Plus,
  Shield,
  CalendarCheck,
  Wallet,
  Briefcase,
  Users,
  ClipboardList,
  CheckCircle2,
  Clock,
  Eye,
} from 'lucide-react';
import { api, getErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatDateTimeIN, formatINR } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { APP_DEFAULTS } from '../../config/constants';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DataTable } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';

const toDateKey = (dt = new Date()) => {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const STATUS_TONE = {
  PRESENT: 'success',
  HALF_DAY: 'warning',
  ABSENT: 'danger',
  LEAVE: 'info',
};

export function EmployeesPage() {
  const toast = useToast();
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState('attendance'); // attendance | payroll | work | staff | audit | permissions
  const [selectedDate, setSelectedDate] = useState(() => toDateKey());
  const [selectedMonth, setSelectedMonth] = useState(() => toDateKey().slice(0, 7));

  const [trackingRows, setTrackingRows] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [rolesData, setRolesData] = useState({ roles: [], permissions: [] });
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add Employee Modal
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: APP_DEFAULTS.demoStaffPassword,
    roleId: '',
    designation: '',
    department: 'Operations',
    salary: '',
  });
  const [saving, setSaving] = useState(false);

  // Pay / Adjust Salary Modal
  const [payModalEmp, setPayModalEmp] = useState(null);
  const [payForm, setPayForm] = useState({
    baseSalary: '',
    bonus: '0',
    deduction: '0',
    paymentMethod: 'BANK_TRANSFER',
    notes: '',
  });
  const [paySaving, setPaySaving] = useState(false);

  // Log Daily Work Modal
  const [workModalOpen, setWorkModalOpen] = useState(false);
  const [workForm, setWorkForm] = useState({
    employeeId: '',
    taskTitle: '',
    category: 'BILLING',
    status: 'DONE',
    notes: '',
  });
  const [workSaving, setWorkSaving] = useState(false);

  // Employee Overall Overview Modal
  const [overviewEmp, setOverviewEmp] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, trackRes, roleRes, logRes] = await Promise.all([
        api.get('/employees'),
        api.get(`/employees/tracking?date=${selectedDate}&month=${selectedMonth}`),
        api.get('/employees/roles/all'),
        api.get('/employees/audit-logs'),
      ]);
      setEmployees(empRes.data.data || []);
      setTrackingRows(trackRes.data.data?.employees || []);
      setRolesData(roleRes.data.data || { roles: [], permissions: [] });
      setAuditLogs(logRes.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedMonth, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const summary = useMemo(() => {
    const totalStaff = trackingRows.length;
    const presentToday = trackingRows.filter((r) => r.attendance?.status === 'PRESENT').length;
    const halfToday = trackingRows.filter((r) => r.attendance?.status === 'HALF_DAY').length;
    const totalPayroll = trackingRows.reduce((s, r) => s + Number(r.payroll?.netPayable || 0), 0);
    const paidStaff = trackingRows.filter((r) => r.payroll?.status === 'PAID').length;
    const totalBillsToday = trackingRows.reduce((s, r) => s + Number(r.workDone?.billsCount || 0), 0);
    const totalSalesToday = trackingRows.reduce((s, r) => s + Number(r.workDone?.salesTotal || 0), 0);
    const totalLogsToday = trackingRows.reduce((s, r) => s + Number(r.workDone?.workLogs?.length || 0), 0);
    return {
      totalStaff,
      presentToday,
      halfToday,
      totalPayroll,
      paidStaff,
      totalBillsToday,
      totalSalesToday,
      totalLogsToday,
    };
  }, [trackingRows]);

  const handleMarkAttendance = async (emp, nextStatus, checkIn, checkOut) => {
    try {
      await api.post('/employees/attendance', {
        employeeId: emp.id,
        date: selectedDate,
        status: nextStatus,
        checkIn: checkIn ?? emp.attendance?.checkIn ?? '09:00',
        checkOut: checkOut ?? emp.attendance?.checkOut ?? '21:00',
      });
      toast.success(`${emp.user?.fullName || emp.employeeCode} marked ${nextStatus.replace('_', ' ')}`);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const openPayModal = (emp) => {
    setPayModalEmp(emp);
    setPayForm({
      baseSalary: String(emp.payroll?.baseSalary ?? emp.salary ?? 0),
      bonus: String(emp.payroll?.bonus ?? 0),
      deduction: String(emp.payroll?.deduction ?? 0),
      paymentMethod: emp.payroll?.paymentMethod || 'BANK_TRANSFER',
      notes: emp.payroll?.notes || '',
    });
  };

  const handlePaySalary = async (e) => {
    e.preventDefault();
    if (!payModalEmp) return;
    setPaySaving(true);
    try {
      await api.post('/employees/payroll/pay', {
        employeeId: payModalEmp.id,
        month: selectedMonth,
        baseSalary: Number(payForm.baseSalary || 0),
        bonus: Number(payForm.bonus || 0),
        deduction: Number(payForm.deduction || 0),
        paymentMethod: payForm.paymentMethod,
        notes: payForm.notes,
        status: 'PAID',
      });
      toast.success(`Salary paid & recorded in expenses for ${payModalEmp.user?.fullName}`);
      setPayModalEmp(null);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPaySaving(false);
    }
  };

  const handleLogWork = async (e) => {
    e.preventDefault();
    setWorkSaving(true);
    try {
      await api.post('/employees/work-logs', {
        employeeId: Number(workForm.employeeId),
        date: selectedDate,
        taskTitle: workForm.taskTitle,
        category: workForm.category,
        status: workForm.status,
        notes: workForm.notes,
      });
      toast.success('Daily work entry recorded');
      setWorkModalOpen(false);
      setWorkForm({ employeeId: '', taskTitle: '', category: 'BILLING', status: 'DONE', notes: '' });
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setWorkSaving(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/employees', {
        ...form,
        roleId: Number(form.roleId),
        salary: form.salary ? Number(form.salary) : 0,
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
    { key: 'salary', label: 'Monthly Salary', align: 'right', mono: true, render: (r) => formatINR(r.salary || 0) },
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
        breadcrumbs={[{ label: 'Owner Module' }, { label: 'Employee Tracking' }]}
        title="Employee Tracking, Attendance & Payroll"
        subtitle="Track daily staff attendance, working hours, monthly salaries, and bills/tasks completed per day."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {hasPermission('employees.manage') && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setWorkForm({
                    employeeId: trackingRows[0]?.id || '',
                    taskTitle: '',
                    category: 'BILLING',
                    status: 'DONE',
                    notes: '',
                  });
                  setWorkModalOpen(true);
                }}
              >
                <ClipboardList className="h-3.5 w-3.5" /> Log Work
              </Button>
            )}
            {hasPermission('employees.manage') && (
              <Button
                size="sm"
                onClick={() => {
                  setForm({
                    fullName: '',
                    email: '',
                    phone: '',
                    password: APP_DEFAULTS.demoStaffPassword,
                    roleId: rolesData.roles[2]?.id || rolesData.roles[0]?.id || '',
                    designation: '',
                    department: 'Operations',
                    salary: '',
                  });
                  setFormOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Employee
              </Button>
            )}
          </div>
        }
      />

      {/* Owner Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Attendance ({selectedDate})
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">
            {summary.presentToday} / {summary.totalStaff}
          </div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
            Present today · {summary.halfToday} half-day
          </div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Payroll ({selectedMonth})
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">{formatINR(summary.totalPayroll)}</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
            {summary.paidStaff} / {summary.totalStaff} staff paid
          </div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Staff Bills Done ({selectedDate})
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">{summary.totalBillsToday} bills</div>
          <div className="text-[11px] mt-0.5 font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
            Total billed: {formatINR(summary.totalSalesToday)}
          </div>
        </div>
        <div className="erp-card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--color-ink-muted)' }}>
            Daily Tasks Logged
          </div>
          <div className="mt-1 text-xl font-bold font-mono-num">{summary.totalLogsToday} tasks</div>
          <div className="text-[11px] mt-0.5" style={{ color: 'var(--color-ink-muted)' }}>
            Operational &amp; counter work
          </div>
        </div>
      </div>

      {/* Tabs & Date/Month Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'attendance', label: 'Daily Attendance', icon: CalendarCheck },
            { id: 'payroll', label: 'Salary & Payroll', icon: Wallet },
            { id: 'work', label: 'Work Done Today', icon: Briefcase },
            { id: 'staff', label: 'Staff Directory', icon: Users },
            { id: 'audit', label: 'Audit Logs', icon: ClipboardList },
            { id: 'permissions', label: 'Role Permissions', icon: Shield },
          ].map((tb) => {
            const Icon = tb.icon;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTab(tb.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: tab === tb.id ? 'var(--color-active-bg)' : 'var(--color-surface)',
                  color: tab === tb.id ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                  borderColor: tab === tb.id ? 'var(--color-active-border)' : 'var(--color-border)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {tb.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs">
          {(tab === 'attendance' || tab === 'work') && (
            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold" style={{ color: 'var(--color-ink-muted)' }}>Date:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded border px-2 py-1 text-xs font-mono-num"
              />
            </label>
          )}
          {tab === 'payroll' && (
            <label className="inline-flex items-center gap-1.5">
              <span className="font-semibold" style={{ color: 'var(--color-ink-muted)' }}>Month:</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="rounded border px-2 py-1 text-xs font-mono-num"
              />
            </label>
          )}
        </div>
      </div>

      {/* TAB 1: DAILY ATTENDANCE */}
      {tab === 'attendance' && (
        <div className="erp-card overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr
                className="border-b text-[11px] uppercase tracking-wider"
                style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
              >
                <th className="py-2 px-3">Employee</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Check In</th>
                <th className="py-2 px-3">Check Out</th>
                <th className="py-2 px-3 text-right">Hours</th>
                <th className="py-2 px-3 text-right">Month (P / H / A)</th>
                <th className="py-2 px-3 text-right">Mark Attendance</th>
                <th className="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
              {trackingRows.map((emp) => {
                const att = emp.attendance;
                const st = att?.status || 'ABSENT';
                return (
                  <tr key={emp.id} className="hover:bg-[var(--color-surface-subtle)]">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold">{emp.user?.fullName}</div>
                      <div className="text-[11px] font-mono-num" style={{ color: 'var(--color-ink-muted)' }}>
                        {emp.employeeCode} · {emp.designation}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={STATUS_TONE[st] || 'neutral'}>{st.replace('_', ' ')}</Badge>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="time"
                        disabled={!hasPermission('employees.manage') || st === 'ABSENT' || st === 'LEAVE'}
                        value={att?.checkIn || ''}
                        onChange={(e) => handleMarkAttendance(emp, st, e.target.value, att?.checkOut)}
                        className="rounded border px-1.5 py-0.5 text-xs font-mono-num"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="time"
                        disabled={!hasPermission('employees.manage') || st === 'ABSENT' || st === 'LEAVE'}
                        value={att?.checkOut || ''}
                        onChange={(e) => handleMarkAttendance(emp, st, att?.checkIn, e.target.value)}
                        className="rounded border px-1.5 py-0.5 text-xs font-mono-num"
                      />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num font-semibold">
                      {att?.hoursWorked ? `${att.hoursWorked}h` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num">
                      {emp.monthlySummary.presentDays} / {emp.monthlySummary.halfDays} / {emp.monthlySummary.absentDays}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {hasPermission('employees.manage') && (
                        <div className="inline-flex gap-1">
                          {['PRESENT', 'HALF_DAY', 'ABSENT', 'LEAVE'].map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => handleMarkAttendance(emp, opt)}
                              className="px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer"
                              style={{
                                backgroundColor: st === opt ? 'var(--color-active-bg)' : 'var(--color-surface)',
                                color: st === opt ? 'var(--color-active-fg)' : 'var(--color-ink-muted)',
                                borderColor: 'var(--color-border)',
                              }}
                            >
                              {opt === 'HALF_DAY' ? 'Half' : opt.charAt(0) + opt.slice(1).toLowerCase()}
                            </button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setOverviewEmp(emp)}
                        title="Check overall attendance, salary & daily work"
                      >
                        <Eye className="h-3.5 w-3.5" /> View
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: SALARY & PAYROLL */}
      {tab === 'payroll' && (
        <div className="erp-card overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr
                className="border-b text-[11px] uppercase tracking-wider"
                style={{ backgroundColor: 'var(--color-surface-subtle)', borderColor: 'var(--color-border)', color: 'var(--color-ink-muted)' }}
              >
                <th className="py-2 px-3">Employee</th>
                <th className="py-2 px-3 text-right">Days / Hours</th>
                <th className="py-2 px-3 text-right">Base Salary</th>
                <th className="py-2 px-3 text-right">Bonus</th>
                <th className="py-2 px-3 text-right">Deduction</th>
                <th className="py-2 px-3 text-right">Net Payable</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--color-border)' }}>
              {trackingRows.map((emp) => (
                <tr key={emp.id} className="hover:bg-[var(--color-surface-subtle)]">
                  <td className="py-2.5 px-3">
                    <div className="font-semibold">{emp.user?.fullName}</div>
                    <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                      {emp.designation} · {emp.department}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">
                    {emp.monthlySummary.presentDays}d · {emp.monthlySummary.totalHours}h
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num">{formatINR(emp.payroll.baseSalary)}</td>
                  <td className="py-2.5 px-3 text-right font-mono-num" style={{ color: 'var(--color-success)' }}>
                    +{formatINR(emp.payroll.bonus)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num" style={{ color: 'var(--color-danger)' }}>
                    -{formatINR(emp.payroll.deduction)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-num font-bold">
                    {formatINR(emp.payroll.netPayable)}
                  </td>
                  <td className="py-2.5 px-3">
                    <Badge tone={emp.payroll.status === 'PAID' ? 'success' : 'warning'}>
                      {emp.payroll.status}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {hasPermission('employees.manage') && (
                      <Button
                        size="sm"
                        variant={emp.payroll.status === 'PAID' ? 'secondary' : 'primary'}
                        onClick={() => openPayModal(emp)}
                      >
                        {emp.payroll.status === 'PAID' ? 'Adjust' : 'Pay Salary'}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: WORK DONE IN A DAY */}
      {tab === 'work' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trackingRows.map((emp) => (
            <div key={emp.id} className="erp-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm">{emp.user?.fullName}</div>
                  <div className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    {emp.employeeCode} · {emp.designation} ({emp.department})
                  </div>
                </div>
                <Badge tone={STATUS_TONE[emp.attendance?.status || 'ABSENT'] || 'neutral'}>
                  {emp.attendance?.status?.replace('_', ' ') || 'NOT MARKED'}
                </Badge>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-lg border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{emp.workDone.billsCount}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Bills</div>
                </div>
                <div className="rounded-lg border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{formatINR(emp.workDone.salesTotal)}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Billed Sales</div>
                </div>
                <div className="rounded-lg border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{emp.workDone.stockMovesCount}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Stock Moves</div>
                </div>
                <div className="rounded-lg border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{emp.workDone.auditActionsCount}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Actions</div>
                </div>
              </div>

              <div className="space-y-1.5 border-t pt-2.5" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--color-ink-muted)' }}>
                  <span>Daily Work Logs ({selectedDate})</span>
                  {hasPermission('employees.manage') && (
                    <button
                      type="button"
                      onClick={() => {
                        setWorkForm({ employeeId: emp.id, taskTitle: '', category: 'BILLING', status: 'DONE', notes: '' });
                        setWorkModalOpen(true);
                      }}
                      className="hover:underline cursor-pointer"
                      style={{ color: 'var(--color-accent-text)' }}
                    >
                      + Add Task
                    </button>
                  )}
                </div>
                {emp.workDone.workLogs.length === 0 ? (
                  <p className="text-[11px]" style={{ color: 'var(--color-ink-muted)' }}>
                    No manual tasks logged for this date.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {emp.workDone.workLogs.map((wl) => (
                      <div
                        key={wl.id}
                        className="flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs"
                        style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {wl.status === 'DONE' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-success)' }} />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--color-warning)' }} />
                          )}
                          <span className="truncate font-medium">{wl.taskTitle}</span>
                        </div>
                        <Badge tone="neutral">{wl.category}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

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

      {/* Employee Overall Overview Modal */}
      <Modal
        open={Boolean(overviewEmp)}
        onClose={() => setOverviewEmp(null)}
        title={`Employee Overview — ${overviewEmp?.user?.fullName || ''}`}
        subtitle={overviewEmp ? `${overviewEmp.employeeCode} · ${overviewEmp.designation} (${overviewEmp.department})` : ''}
        size="lg"
      >
        {overviewEmp && (
          <div className="space-y-4 text-xs">
            <div
              className="rounded-lg border p-3 grid grid-cols-2 sm:grid-cols-4 gap-3"
              style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}
            >
              <div>
                <div style={{ color: 'var(--color-ink-muted)' }}>Role</div>
                <div className="font-semibold mt-0.5">{overviewEmp.user?.role?.displayName || 'Staff'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--color-ink-muted)' }}>Phone</div>
                <div className="font-mono-num font-semibold mt-0.5">{overviewEmp.user?.phone || '—'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--color-ink-muted)' }}>Email</div>
                <div className="font-mono-num truncate mt-0.5">{overviewEmp.user?.email || '—'}</div>
              </div>
              <div>
                <div style={{ color: 'var(--color-ink-muted)' }}>Last Login</div>
                <div className="font-mono-num mt-0.5">{formatDateTimeIN(overviewEmp.user?.lastLoginAt)}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center justify-between font-bold">
                  <span>Attendance ({selectedDate})</span>
                  <Badge tone={STATUS_TONE[overviewEmp.attendance?.status || 'ABSENT'] || 'neutral'}>
                    {(overviewEmp.attendance?.status || 'ABSENT').replace('_', ' ')}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono-num">
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Check In</div>
                    <div className="font-semibold">{overviewEmp.attendance?.checkIn || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Check Out</div>
                    <div className="font-semibold">{overviewEmp.attendance?.checkOut || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Hours</div>
                    <div className="font-semibold">{overviewEmp.attendance?.hoursWorked ? `${overviewEmp.attendance.hoursWorked}h` : '—'}</div>
                  </div>
                </div>
                <div className="pt-1.5 border-t flex justify-between font-mono-num text-[11px]" style={{ borderColor: 'var(--color-border)' }}>
                  <span>Month ({selectedMonth}):</span>
                  <span>
                    P: <strong>{overviewEmp.monthlySummary.presentDays}</strong> · H: <strong>{overviewEmp.monthlySummary.halfDays}</strong> · A: <strong>{overviewEmp.monthlySummary.absentDays}</strong> · {overviewEmp.monthlySummary.totalHours}h
                  </span>
                </div>
              </div>

              <div className="rounded-lg border p-3 space-y-2" style={{ borderColor: 'var(--color-border)' }}>
                <div className="flex items-center justify-between font-bold">
                  <span>Salary ({selectedMonth})</span>
                  <Badge tone={overviewEmp.payroll.status === 'PAID' ? 'success' : 'warning'}>
                    {overviewEmp.payroll.status}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono-num">
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Base</div>
                    <div className="font-semibold">{formatINR(overviewEmp.payroll.baseSalary)}</div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Bonus</div>
                    <div className="font-semibold" style={{ color: 'var(--color-success)' }}>+{formatINR(overviewEmp.payroll.bonus)}</div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Deduction</div>
                    <div className="font-semibold" style={{ color: 'var(--color-danger)' }}>-{formatINR(overviewEmp.payroll.deduction)}</div>
                  </div>
                </div>
                <div className="pt-1.5 border-t flex items-center justify-between" style={{ borderColor: 'var(--color-border)' }}>
                  <span>Net Payable: <strong className="font-mono-num text-sm">{formatINR(overviewEmp.payroll.netPayable)}</strong></span>
                  {hasPermission('employees.manage') && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        const target = overviewEmp;
                        setOverviewEmp(null);
                        openPayModal(target);
                      }}
                    >
                      {overviewEmp.payroll.status === 'PAID' ? 'Adjust' : 'Pay Salary'}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-lg border p-3 space-y-2.5" style={{ borderColor: 'var(--color-border)' }}>
              <div className="flex items-center justify-between">
                <span className="font-bold">Work Done ({selectedDate})</span>
                {hasPermission('employees.manage') && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const empId = overviewEmp.id;
                      setOverviewEmp(null);
                      setWorkForm({ employeeId: empId, taskTitle: '', category: 'BILLING', status: 'DONE', notes: '' });
                      setWorkModalOpen(true);
                    }}
                  >
                    <Plus className="h-3 w-3" /> Log Task
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{overviewEmp.workDone.billsCount}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Bills Done</div>
                </div>
                <div className="rounded border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{formatINR(overviewEmp.workDone.salesTotal)}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Billed Sales</div>
                </div>
                <div className="rounded border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{overviewEmp.workDone.stockMovesCount}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>Stock Moves</div>
                </div>
                <div className="rounded border p-2" style={{ borderColor: 'var(--color-border)' }}>
                  <div className="font-mono-num font-bold text-sm">{overviewEmp.workDone.auditActionsCount}</div>
                  <div className="text-[10px]" style={{ color: 'var(--color-ink-muted)' }}>System Actions</div>
                </div>
              </div>
              {overviewEmp.workDone.workLogs.length > 0 && (
                <div className="space-y-1 pt-1">
                  {overviewEmp.workDone.workLogs.map((wl) => (
                    <div
                      key={wl.id}
                      className="flex items-center justify-between gap-2 rounded border px-2.5 py-1.5"
                      style={{ borderColor: 'var(--color-border)', backgroundColor: 'var(--color-surface-subtle)' }}
                    >
                      <span className="font-medium truncate">{wl.taskTitle}</span>
                      <Badge tone="neutral">{wl.category}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Pay / Adjust Salary Modal */}
      <Modal
        open={Boolean(payModalEmp)}
        onClose={() => setPayModalEmp(null)}
        title={`Salary Payment — ${payModalEmp?.user?.fullName || ''}`}
        subtitle={`Month: ${selectedMonth}`}
        size="md"
      >
        <form onSubmit={handlePaySalary} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div>
            <label className="block text-xs font-medium mb-1">Base Monthly Salary (₹)</label>
            <input
              type="number"
              min="0"
              required
              value={payForm.baseSalary}
              onChange={(e) => setPayForm((f) => ({ ...f, baseSalary: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Payment Method</label>
            <select
              value={payForm.paymentMethod}
              onChange={(e) => setPayForm((f) => ({ ...f, paymentMethod: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Bonus / Incentive (₹)</label>
            <input
              type="number"
              min="0"
              value={payForm.bonus}
              onChange={(e) => setPayForm((f) => ({ ...f, bonus: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Deduction / Advance (₹)</label>
            <input
              type="number"
              min="0"
              value={payForm.deduction}
              onChange={(e) => setPayForm((f) => ({ ...f, deduction: e.target.value }))}
              className="w-full rounded-md border px-3 py-2 font-mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Notes</label>
            <input
              value={payForm.notes}
              onChange={(e) => setPayForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional salary remark..."
              className="w-full rounded-md border px-3 py-2"
            />
          </div>
          <div
            className="sm:col-span-2 rounded-lg p-3 flex items-center justify-between text-xs font-bold"
            style={{ backgroundColor: 'var(--color-surface-subtle)' }}
          >
            <span>Net Payable Salary</span>
            <span className="font-mono-num text-base">
              {formatINR(Math.max(0, Number(payForm.baseSalary || 0) + Number(payForm.bonus || 0) - Number(payForm.deduction || 0)))}
            </span>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setPayModalEmp(null)}>Cancel</Button>
            <Button type="submit" loading={paySaving}>Confirm &amp; Pay Salary</Button>
          </div>
        </form>
      </Modal>

      {/* Log Daily Work Modal */}
      <Modal open={workModalOpen} onClose={() => setWorkModalOpen(false)} title="Log Employee Daily Work" size="md">
        <form onSubmit={handleLogWork} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Employee *</label>
            <select
              required
              value={workForm.employeeId}
              onChange={(e) => setWorkForm((f) => ({ ...f, employeeId: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="">Select Employee</option>
              {trackingRows.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.user?.fullName} ({emp.employeeCode})
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Work / Task Done *</label>
            <input
              required
              placeholder="E.g. Restocked Rack 4 rice bags & checked expiry"
              value={workForm.taskTitle}
              onChange={(e) => setWorkForm((f) => ({ ...f, taskTitle: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Category</label>
            <select
              value={workForm.category}
              onChange={(e) => setWorkForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="BILLING">Billing</option>
              <option value="STOCK">Stock &amp; Rack</option>
              <option value="DELIVERY">Delivery</option>
              <option value="CLEANING">Store Upkeep</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Status</label>
            <select
              value={workForm.status}
              onChange={(e) => setWorkForm((f) => ({ ...f, status: e.target.value }))}
              className="w-full rounded-md border px-3 py-2"
            >
              <option value="DONE">Done</option>
              <option value="IN_PROGRESS">In Progress</option>
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setWorkModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={workSaving}>Save Work Log</Button>
          </div>
        </form>
      </Modal>

      {/* Register Store Employee Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Register Store Employee" size="md">
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium mb-1">Full Name *</label>
            <input required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} className="w-full rounded-md border px-3 py-2" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email *</label>
            <input type="email" required value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-md border px-3 py-2" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Phone</label>
            <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Assigned Role *</label>
            <select required value={form.roleId} onChange={(e) => setForm((f) => ({ ...f, roleId: e.target.value }))} className="w-full rounded-md border px-3 py-2">
              {rolesData.roles.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Monthly Salary (₹)</label>
            <input type="number" min="0" value={form.salary} onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))} className="w-full rounded-md border px-3 py-2 font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Designation</label>
            <input value={form.designation} onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))} placeholder="E.g. Counter Cashier" className="w-full rounded-md border px-3 py-2" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Initial Password *</label>
            <input type="password" required minLength={6} value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="w-full rounded-md border px-3 py-2" />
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
