import React, { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Printer, ShieldCheck, Upload } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { Lang } from '../shared/constants.ts';
import type { StaffUser } from './DashboardView.tsx';
import type { ReferenceData } from './PatientsModule.tsx';
import { EmptyState, formatTSh, StatusText } from './PortalUI.tsx';

export function ReportsAndAdminModule({
  staff,
  lang,
  refs,
  mode,
  onReloadRefs,
  onToast,
}: {
  staff: StaffUser;
  lang: Lang;
  refs: ReferenceData;
  mode: 'reports' | 'attendants' | 'staff' | 'audit_logs' | 'migrations' | 'backups' | 'settings';
  onReloadRefs: () => Promise<void>;
  onToast: (msg: string, type: 'success' | 'error') => void;
}) {
  // Quarterly Reports
  const [startMonth, setStartMonth] = useState(new Date().toISOString().slice(0, 7));
  const [report, setReport] = useState<any | null>(null);
  const [narratives, setNarratives] = useState({
    section8Challenges: '',
    section9Achievements: '',
    section10Lessons: '',
    section11Recommendations: '',
  });

  // Attendants
  const [attEdits, setAttEdits] = useState<Record<number, { fullName: string; isActive: boolean; notes: string }>>({});

  // Staff & Attendance
  const [staffList, setStaffList] = useState<any[]>([]);
  const [staffForm, setStaffForm] = useState({ email: '', fullName: '', username: '', roleId: '' });
  const [attendanceList, setAttendanceList] = useState<any[]>([]);

  // Audit logs
  const [logs, setLogs] = useState<any[]>([]);
  const [logModule, setLogModule] = useState('all');

  // Migrations
  const [migRows, setMigRows] = useState<any[]>([]);
  const [migName, setMigName] = useState('');
  const [migType, setMigType] = useState<'xlsx' | 'json'>('xlsx');
  const [migPreview, setMigPreview] = useState<any | null>(null);
  const [migLogs, setMigLogs] = useState<any[]>([]);

  // Backups
  const [backups, setBackups] = useState<any[]>([]);

  // Settings & RBAC matrix
  const [matrix, setMatrix] = useState<{ roles: any[]; permissions: any[]; rolePermissions: any[] } | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [settingsRows, setSettingsRows] = useState<any[]>([]);
  const [newService, setNewService] = useState({ name: '', defaultAmount: '' });
  const [newDropdown, setNewDropdown] = useState({ groupKey: 'expense_category', value: '', labelEn: '', labelSw: '' });

  const loadReport = useCallback(async () => {
    const res = await authFetch(`/api/reports/quarterly?startMonth=${encodeURIComponent(startMonth)}`);
    const json = await res.json();
    if (res.ok) {
      setReport(json);
      setNarratives({
        section8Challenges: json.narratives?.section8Challenges ?? '',
        section9Achievements: json.narratives?.section9Achievements ?? '',
        section10Lessons: json.narratives?.section10Lessons ?? '',
        section11Recommendations: json.narratives?.section11Recommendations ?? '',
      });
    }
  }, [startMonth]);

  useEffect(() => {
    if (mode === 'reports') loadReport();
    if (mode === 'attendants') {
      const m: Record<number, { fullName: string; isActive: boolean; notes: string }> = {};
      refs.attendants.forEach((a) => {
        m[a.positionNumber] = { fullName: a.fullName, isActive: a.isActive, notes: a.notes };
      });
      setAttEdits(m);
    }
    if (mode === 'staff') {
      authFetch('/api/staff').then((r) => r.json()).then((j) => setStaffList(j.staff ?? []));
      if (staff.permissions.includes('attendance:view')) {
        authFetch('/api/attendance').then((r) => r.json()).then((j) => setAttendanceList(j.attendance ?? []));
      }
    }
    if (mode === 'audit_logs') {
      authFetch(`/api/audit-logs?module=${logModule}`).then((r) => r.json()).then((j) => setLogs(j.logs ?? []));
    }
    if (mode === 'migrations') {
      authFetch('/api/migrations/logs').then((r) => r.json()).then((j) => setMigLogs(j.logs ?? []));
    }
    if (mode === 'backups') {
      authFetch('/api/backups').then((r) => r.json()).then((j) => setBackups(j.backups ?? []));
    }
    if (mode === 'settings') {
      authFetch('/api/permissions-matrix').then((r) => r.json()).then((j) => {
        setMatrix(j);
        if (!selectedRoleId && j.roles?.length) {
          const nonAdmin = j.roles.find((x: any) => x.code !== 'administrator') ?? j.roles[0];
          setSelectedRoleId(nonAdmin.id);
        }
      });
      authFetch('/api/settings').then((r) => r.json()).then((j) => setSettingsRows(j.settings ?? []));
    }
  }, [mode, loadReport, refs.attendants, logModule, staff.permissions, selectedRoleId]);

  // ── QUARTERLY REPORT ──────────────────────────────────────────────────────
  if (mode === 'reports') {
    function exportExcel() {
      if (!report) return;
      const wb = XLSX.utils.book_new();
      const summary = [
        ['Mount Horeb Recreational Organization — Quarterly Report'],
        ['Quarter Start Month (B4)', report.quarterStartMonth],
        ['Date Range', `${report.startDate} to ${report.endDate}`],
        [],
        ['Metric', 'Value'],
        ['Total Patients', report.patients.total],
        ['Mwanaume', report.patients.male],
        ['Mwanamke', report.patients.female],
        ['Wanandoa', report.patients.couple],
        ['Payments Required (TSh)', report.payments.totalRequired],
        ['Payments Received (TSh)', report.payments.totalReceived],
        ['Outstanding Balance (TSh)', report.payments.totalOutstanding],
        ['Cash Handed Over (TSh)', report.cashHandovers.totalHandedOver],
        ['Reconciliation Difference (TSh)', report.cashHandovers.totalDifference],
        ['Expenses Total (TSh)', report.expenses.total],
        ['Expenses Approved (TSh)', report.expenses.approved],
        ['Expenses Pending (TSh)', report.expenses.pending],
        ['Expenses Rejected (TSh)', report.expenses.rejected],
        ['Section 8 - Challenges', narratives.section8Challenges],
        ['Section 9 - Achievements', narratives.section9Achievements],
        ['Section 10 - Lessons', narratives.section10Lessons],
        ['Section 11 - Recommendations', narratives.section11Recommendations],
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Ripoti ya Miezi 3');
      XLSX.writeFile(wb, `Mount_Horeb_Report_${report.quarterStartMonth}.xlsx`);
    }

    async function saveNarratives() {
      const res = await authFetch('/api/reports/quarterly/narratives', {
        method: 'PUT',
        body: JSON.stringify({ quarterStartMonth: startMonth, ...narratives }),
      });
      if (res.ok) onToast('Narrative sections saved.', 'success');
      else onToast('Could not save narratives.', 'error');
    }

    return (
      <div className="space-y-6 print-container">
        <div className="no-print rounded-xl border border-[#E1E5DF] bg-white p-5 flex flex-wrap items-end justify-between gap-4">
          <label className="text-xs text-[#54635B] space-y-1 block">
            <span>{lang === 'en' ? 'First Month of Quarter (Cell B4)' : 'Mwezi wa Kwanza wa Robo Mwaka (B4)'}</span>
            <input type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm font-mono" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button onClick={exportExcel} className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-lg border border-[#CBD3C8] bg-white text-sm font-medium">
              <Download className="w-4 h-4" /> Export Excel
            </button>
            <button onClick={() => window.print()} className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-lg bg-[#245440] text-white text-sm font-medium">
              <Printer className="w-4 h-4" /> Print / PDF
            </button>
          </div>
        </div>

        {report && (
          <div className="space-y-6">
            <div className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
              <div className="border-b border-[#E1E5DF] pb-3">
                <h2 className="font-serif text-3xl font-semibold text-[#1B241F]">Ripoti ya Miezi 3 — {report.months.join(', ')}</h2>
                <p className="text-xs text-[#54635B]">{report.startDate} to {report.endDate} · Calculated automatically from centralized PostgreSQL records.</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                <div><div className="text-xs text-[#54635B]">Patients Registered</div><div className="font-mono text-2xl tabular-nums">{report.patients.total}</div><div className="text-[11px] text-[#75837B]">M: {report.patients.male} · F: {report.patients.female} · C: {report.patients.couple}</div></div>
                <div><div className="text-xs text-[#54635B]">Payments Received</div><div className="font-mono text-xl tabular-nums text-[#1E6B47]">{formatTSh(report.payments.totalReceived)}</div><div className="text-[11px] text-[#75837B]">Cash: {formatTSh(report.payments.cashReceived)}</div></div>
                <div><div className="text-xs text-[#54635B]">Outstanding Balance</div><div className="font-mono text-xl tabular-nums text-[#9A6316]">{formatTSh(report.payments.totalOutstanding)}</div></div>
                <div><div className="text-xs text-[#54635B]">Expenses (Approved)</div><div className="font-mono text-xl tabular-nums">{formatTSh(report.expenses.approved)}</div><div className="text-[11px] text-[#75837B]">Pending: {formatTSh(report.expenses.pending)} · Rej: {formatTSh(report.expenses.rejected)}</div></div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[#E1E5DF] text-xs">
                <div><strong>Cash Handovers:</strong> {formatTSh(report.cashHandovers.totalHandedOver)} · Diff: {formatTSh(report.cashHandovers.totalDifference)}</div>
                <div><strong>Patient Feedback:</strong> {report.patientFeedback.count} entries · Avg hospitality {report.patientFeedback.avgHospitality || '—'}/4</div>
                <div><strong>Collector Feedback:</strong> {report.collectorFeedback.count} entries · Needs Coordinator: {report.collectorFeedback.coordinatorContactYes}</div>
              </div>
            </div>

            <div className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
              <h3 className="font-serif text-2xl font-semibold text-[#1B241F]">Narrative Sections (8–11)</h3>
              <label className="block text-xs text-[#54635B] space-y-1">
                <span>8. Challenges (Changamoto)</span>
                <textarea rows={2} className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={narratives.section8Challenges} onChange={(e) => setNarratives({ ...narratives, section8Challenges: e.target.value })} />
              </label>
              <label className="block text-xs text-[#54635B] space-y-1">
                <span>9. Achievements (Mafanikio)</span>
                <textarea rows={2} className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={narratives.section9Achievements} onChange={(e) => setNarratives({ ...narratives, section9Achievements: e.target.value })} />
              </label>
              <label className="block text-xs text-[#54635B] space-y-1">
                <span>10. Lessons Learned (Mafunzo)</span>
                <textarea rows={2} className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={narratives.section10Lessons} onChange={(e) => setNarratives({ ...narratives, section10Lessons: e.target.value })} />
              </label>
              <label className="block text-xs text-[#54635B] space-y-1">
                <span>11. Recommendations (Mapendekezo)</span>
                <textarea rows={2} className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={narratives.section11Recommendations} onChange={(e) => setNarratives({ ...narratives, section11Recommendations: e.target.value })} />
              </label>
              <button onClick={saveNarratives} className="no-print px-5 py-2.5 rounded-lg bg-[#245440] text-white text-sm font-medium">Save Narratives</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── ATTENDANTS (5 configurable positions) ─────────────────────────────────
  if (mode === 'attendants') {
    async function saveAttendant(pos: number) {
      const d = attEdits[pos];
      if (!d) return;
      const res = await authFetch(`/api/attendants/${pos}`, {
        method: 'PUT',
        body: JSON.stringify(d),
      });
      if (res.ok) {
        onToast(`Attendant position ${pos} updated.`, 'success');
        await onReloadRefs();
      } else {
        const j = await res.json();
        onToast(j.error || 'Update failed.', 'error');
      }
    }

    return (
      <div className="space-y-4">
        <p className="text-sm text-[#54635B]">
          Five configurable attendant positions. Positions 1 & 2 preserve existing workbook names (<strong>Mwalimu Stive Dennis</strong> and <strong>Judith Sulle</strong>). Positions 3–5 remain open for administrator assignment.
        </p>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((pos) => {
            const d = attEdits[pos] ?? { fullName: '', isActive: false, notes: '' };
            return (
              <div key={pos} className="rounded-xl border border-[#E1E5DF] bg-white p-5 flex flex-col md:flex-row md:items-center gap-4">
                <div className="w-28 text-xs font-mono text-[#245440]">Attendant {pos}</div>
                <input
                  value={d.fullName}
                  onChange={(e) => setAttEdits({ ...attEdits, [pos]: { ...d, fullName: e.target.value } })}
                  placeholder="Unassigned — enter name"
                  className="flex-1 min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm"
                />
                <label className="inline-flex items-center gap-2 text-xs text-[#54635B]">
                  <input type="checkbox" checked={d.isActive} onChange={(e) => setAttEdits({ ...attEdits, [pos]: { ...d, isActive: e.target.checked } })} />
                  Active
                </label>
                {staff.permissions.includes('attendants:manage') && (
                  <button onClick={() => saveAttendant(pos)} className="px-4 py-2 rounded-lg bg-[#245440] text-white text-xs font-medium">Save</button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ── STAFF & ATTENDANCE ────────────────────────────────────────────────────
  if (mode === 'staff') {
    async function addStaff(e: React.FormEvent) {
      e.preventDefault();
      const res = await authFetch('/api/staff', {
        method: 'POST',
        body: JSON.stringify({ ...staffForm, roleId: Number(staffForm.roleId), status: 'active' }),
      });
      const json = await res.json();
      if (!res.ok) { onToast(json.error, 'error'); return; }
      onToast('Staff account pre-registered. They can now sign in with Google.', 'success');
      setStaffForm({ email: '', fullName: '', username: '', roleId: '' });
      const refreshed = await authFetch('/api/staff').then((r) => r.json());
      setStaffList(refreshed.staff ?? []);
    }

    async function patchStaff(id: number, patch: Record<string, unknown>) {
      const res = await authFetch(`/api/staff/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      const json = await res.json();
      if (!res.ok) { onToast(json.error, 'error'); return; }
      onToast('Staff updated.', 'success');
      const refreshed = await authFetch('/api/staff').then((r) => r.json());
      setStaffList(refreshed.staff ?? []);
    }

    return (
      <div className="space-y-6">
        <form onSubmit={addStaff} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
          <h2 className="font-serif text-2xl font-semibold">Pre-register Staff Account</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required placeholder="Full Name" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={staffForm.fullName} onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })} />
            <input required type="email" placeholder="Google Email" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
            <input required placeholder="Username" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={staffForm.username} onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })} />
            <select required className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={staffForm.roleId} onChange={(e) => setStaffForm({ ...staffForm, roleId: e.target.value })}>
              <option value="">Assign role...</option>
              {refs.roles.map((r) => <option key={r.id} value={r.id}>{r.nameEn} ({r.nameSw})</option>)}
            </select>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#245440] text-white text-sm font-medium">Create Individual Account</button>
        </form>

        <div className="rounded-xl border border-[#E1E5DF] bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F8F6] text-xs text-[#54635B] border-b border-[#E1E5DF]">
              <tr>
                <th className="py-3 px-4 text-left">Staff</th>
                <th className="py-3 px-4 text-left">Role</th>
                <th className="py-3 px-4 text-left">Status</th>
                <th className="py-3 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E5DF]">
              {staffList.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4">
                    <div className="font-medium">{u.fullName}</div>
                    <div className="text-xs text-[#54635B]">{u.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={u.roleId ?? ''}
                      onChange={(e) => patchStaff(u.id, { roleId: Number(e.target.value) })}
                      disabled={u.id === staff.id}
                      className="min-h-[36px] px-2 rounded border border-[#CBD3C8] bg-white text-xs disabled:opacity-60"
                    >
                      <option value="">— Unassigned —</option>
                      {refs.roles.map((r) => <option key={r.id} value={r.id}>{r.nameEn}</option>)}
                    </select>
                  </td>
                  <td className="py-3 px-4"><StatusText status={u.status} /></td>
                  <td className="py-3 px-4 text-right">
                    {u.id !== staff.id && (
                      <button
                        onClick={() => patchStaff(u.id, { status: u.status === 'active' ? 'suspended' : 'active' })}
                        className="text-xs font-medium text-[#245440] hover:underline"
                      >
                        {u.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {attendanceList.length > 0 && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5">
            <h3 className="font-serif text-xl font-semibold mb-2">Attendance Log</h3>
            <div className="text-xs text-[#54635B] space-y-1">
              {attendanceList.slice(0, 10).map((a) => (
                <div key={a.id}>{a.attendanceDate} · {a.staffName} · {a.status}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── AUDIT LOGS ────────────────────────────────────────────────────────────
  if (mode === 'audit_logs') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-[#54635B]">Immutable audit trail recording actions, role decisions, and value changes.</p>
          <select value={logModule} onChange={(e) => setLogModule(e.target.value)} className="min-h-[38px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-xs">
            <option value="all">All modules</option>
            <option value="auth">auth</option>
            <option value="patients">patients</option>
            <option value="patient_edits">patient_edits</option>
            <option value="payments">payments</option>
            <option value="cash_handovers">cash_handovers</option>
            <option value="expenses">expenses</option>
            <option value="settings">settings</option>
            <option value="backups">backups</option>
          </select>
        </div>
        <div className="rounded-xl border border-[#E1E5DF] bg-white overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F7F8F6] text-[#54635B] border-b border-[#E1E5DF]">
              <tr>
                <th className="py-2.5 px-4 text-left">Timestamp</th>
                <th className="py-2.5 px-4 text-left">User / Role</th>
                <th className="py-2.5 px-4 text-left">Module / Action</th>
                <th className="py-2.5 px-4 text-left">Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E5DF]">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">{new Date(l.createdAt).toLocaleString()}</td>
                  <td className="py-2.5 px-4">{l.userName} <span className="text-[#75837B]">({l.userRole})</span></td>
                  <td className="py-2.5 px-4">{l.module} · <strong>{l.action}</strong></td>
                  <td className="py-2.5 px-4 font-mono text-[#245440]">{l.recordRef || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // ── CONTROLLED MIGRATION (.xlsx / .json, blocks Asha J. Mushi) ────────────
  if (mode === 'migrations') {
    async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
      const file = e.target.files?.[0];
      if (!file) return;
      setMigName(file.name);
      try {
        let extracted: any[] = [];
        if (file.name.toLowerCase().endsWith('.json')) {
          setMigType('json');
          const txt = await file.text();
          const parsed = JSON.parse(txt);
          extracted = Array.isArray(parsed) ? parsed : (parsed.data?.patients ?? parsed.patients ?? []);
        } else {
          setMigType('xlsx');
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          const sheetName = wb.SheetNames.find((s) => s.toLowerCase().includes('wagonjwa')) ?? wb.SheetNames[0];
          const sheet = wb.Sheets[sheetName];
          const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
          extracted = rawRows.map((r) => ({
            fileNumber: String(r['fileNumber'] ?? r['Namba ya Faili'] ?? r['Faili'] ?? ''),
            fullName: String(r['fullName'] ?? r['Jina Kamili'] ?? r['Jina la Mgonjwa'] ?? r['Name'] ?? ''),
            arrivalDate: String(r['arrivalDate'] ?? r['Tarehe'] ?? '').slice(0, 10),
            serviceCategory: String(r['serviceCategory'] ?? r['Kundi'] ?? 'Mwanaume'),
            phone: String(r['phone'] ?? r['Simu'] ?? ''),
            address: String(r['address'] ?? r['Makazi'] ?? ''),
            parish: String(r['parish'] ?? r['Parokia'] ?? ''),
            receptionStaffName: String(r['receptionStaffName'] ?? r['Mapokezi'] ?? ''),
          }));
        }
        setMigRows(extracted);
        const res = await authFetch('/api/migrations/preview', {
          method: 'POST',
          body: JSON.stringify({ patients: extracted }),
        });
        const prev = await res.json();
        if (!res.ok) throw new Error(prev.error);
        setMigPreview(prev);
        onToast('Preview generated. Review skipped/error rows before importing.', 'success');
      } catch (err: any) {
        onToast(err.message || 'Could not parse file.', 'error');
      }
    }

    async function confirmImport() {
      const res = await authFetch('/api/migrations/import', {
        method: 'POST',
        body: JSON.stringify({ sourceName: migName, sourceType: migType, patients: migRows }),
      });
      const json = await res.json();
      if (!res.ok) { onToast(json.error, 'error'); return; }
      onToast(`Imported ${json.log.importedCount} record(s); skipped ${json.log.skippedCount}. Pre-migration snapshot saved.`, 'success');
      setMigPreview(null);
      setMigRows([]);
      const refreshed = await authFetch('/api/migrations/logs').then((r) => r.json());
      setMigLogs(refreshed.logs ?? []);
    }

    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
          <h2 className="font-serif text-2xl font-semibold">Controlled Migration (.xlsx / .json)</h2>
          <p className="text-sm text-[#54635B]">
            Automatically creates a pre-migration backup snapshot, preserves file numbers, blocks duplicates, and explicitly skips the workbook instruction example patient (<strong>Asha J. Mushi</strong>).
          </p>
          <label className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-dashed border-[#245440] bg-[#EBF3EE]/40 text-sm font-medium text-[#245440] cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Select Excel (.xlsx) or JSON Backup</span>
            <input type="file" accept=".xlsx,.xls,.json" onChange={handleFile} className="sr-only" />
          </label>

          {migPreview && (
            <div className="pt-4 border-t border-[#E1E5DF] space-y-3 text-sm">
              <div className="flex flex-wrap gap-6 tabular-nums">
                <span className="text-[#1E6B47]"><strong>{migPreview.validCount}</strong> valid</span>
                <span className="text-[#9A6316]"><strong>{migPreview.skippedCount}</strong> skipped</span>
                <span className="text-[#A62E2E]"><strong>{migPreview.errorCount}</strong> errors</span>
              </div>
              {migPreview.skipped.length > 0 && (
                <div className="text-xs bg-[#FDF5E7] p-3 rounded-lg space-y-1">
                  {migPreview.skipped.slice(0, 10).map((s: any, i: number) => <div key={i}>Row {s.row} ({s.fullName}): {s.reason}</div>)}
                </div>
              )}
              {migPreview.errors.length > 0 && (
                <div className="text-xs bg-[#FBECEC] p-3 rounded-lg space-y-1">
                  {migPreview.errors.slice(0, 10).map((s: any, i: number) => <div key={i}>Row {s.row}: {s.reason}</div>)}
                </div>
              )}
              {migPreview.validCount > 0 && (
                <button onClick={confirmImport} className="px-5 py-2.5 rounded-lg bg-[#245440] text-white text-sm font-medium">
                  Confirm Import ({migPreview.validCount} records)
                </button>
              )}
            </div>
          )}
        </div>

        {migLogs.length > 0 && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2 text-xs">
            <h3 className="font-serif text-xl font-semibold">Migration History</h3>
            {migLogs.map((l) => (
              <div key={l.id} className="py-2 border-t border-[#E1E5DF] flex justify-between">
                <span><strong>{l.sourceName}</strong> ({l.sourceType}) — Imported: {l.importedCount}, Skipped: {l.skippedCount}, Errors: {l.errorCount}</span>
                <span className="font-mono text-[#75837B]">{new Date(l.createdAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── VERIFIED BACKUPS ──────────────────────────────────────────────────────
  if (mode === 'backups') {
    async function createBackup() {
      const res = await authFetch('/api/backups/create', {
        method: 'POST',
        body: JSON.stringify({ label: `Manual Backup ${new Date().toISOString().slice(0, 10)}` }),
      });
      const json = await res.json();
      if (!res.ok) { onToast(json.error, 'error'); return; }
      const blob = new Blob([JSON.stringify(json.archive, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mount_horeb_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast(`Verified backup created (SHA-256: ${json.checksumSha256.slice(0, 12)}...).`, 'success');
      const refreshed = await authFetch('/api/backups').then((r) => r.json());
      setBackups(refreshed.backups ?? []);
    }

    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[#E1E5DF] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-serif text-2xl font-semibold">Backups & Verification</h2>
            <p className="text-sm text-[#54635B]">Download a restorable JSON database snapshot verified with SHA-256 checksums.</p>
          </div>
          <button onClick={createBackup} className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-lg bg-[#245440] text-white text-sm font-medium">
            <ShieldCheck className="w-4 h-4" /> Create & Download Verified Backup
          </button>
        </div>

        {backups.length === 0 ? (
          <EmptyState title="No backups recorded yet" description="Create a manual snapshot to begin backup verification history." />
        ) : (
          <div className="rounded-xl border border-[#E1E5DF] bg-white divide-y divide-[#E1E5DF] text-xs">
            {backups.map((b) => (
              <div key={b.id} className="p-4 flex flex-wrap justify-between gap-2">
                <div>
                  <strong className="text-sm text-[#1B241F]">{b.label}</strong>
                  <div className="font-mono text-[#75837B] mt-0.5">SHA-256: {b.checksumSha256.slice(0, 20)}... · {(b.sizeBytes / 1024).toFixed(1)} KB</div>
                </div>
                <div className="text-right">
                  <StatusText status={b.verified ? 'verified' : 'pending'} label={b.verified ? 'Verified' : 'Unverified'} />
                  <div className="text-[#75837B] mt-0.5">{new Date(b.createdAt).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── SETTINGS, RBAC MATRIX, SERVICES & UNRESOLVED REGISTER ─────────────────
  const unresolvedRow = settingsRows.find((s) => s.key === 'unresolved_requirements');
  const unresolvedList: any[] = Array.isArray(unresolvedRow?.value) ? unresolvedRow.value : [];

  async function togglePerm(roleId: number, permissionId: number, allowed: boolean) {
    const res = await authFetch('/api/permissions-matrix', {
      method: 'PUT',
      body: JSON.stringify({ roleId, permissionId, allowed }),
    });
    const json = await res.json();
    if (!res.ok) { onToast(json.error, 'error'); return; }
    const fresh = await authFetch('/api/permissions-matrix').then((r) => r.json());
    setMatrix(fresh);
    onToast('Permission updated.', 'success');
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/services', {
      method: 'POST',
      body: JSON.stringify({ name: newService.name, defaultAmount: Number(newService.defaultAmount) || 0 }),
    });
    const json = await res.json();
    if (!res.ok) { onToast(json.error, 'error'); return; }
    setNewService({ name: '', defaultAmount: '' });
    await onReloadRefs();
    onToast('Service added.', 'success');
  }

  async function addDropdown(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/dropdowns', {
      method: 'POST',
      body: JSON.stringify(newDropdown),
    });
    const json = await res.json();
    if (!res.ok) { onToast(json.error, 'error'); return; }
    setNewDropdown({ ...newDropdown, value: '', labelEn: '', labelSw: '' });
    await onReloadRefs();
    onToast('Option added.', 'success');
  }

  const modulesList = matrix ? Array.from(new Set(matrix.permissions.map((p) => p.module))) : [];
  const actionsList = ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'print', 'manage'];

  return (
    <div className="space-y-8">
      {/* Services Configurator */}
      <section className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Official Services Provided ("Huduma iliyotolewa")</h2>
        <p className="text-xs text-[#54635B]">No services are assumed. Configure the official Mount Horeb list here.</p>
        <form onSubmit={addService} className="flex flex-wrap gap-3">
          <input required placeholder="Service name" className="flex-1 min-w-[200px] min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={newService.name} onChange={(e) => setNewService({ ...newService, name: e.target.value })} />
          <input type="number" min={0} placeholder="Default TSh" className="w-36 min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={newService.defaultAmount} onChange={(e) => setNewService({ ...newService, defaultAmount: e.target.value })} />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#245440] text-white text-sm font-medium">Add Service</button>
        </form>
        {refs.services.length > 0 && (
          <div className="divide-y divide-[#E1E5DF] text-sm">
            {refs.services.map((s) => (
              <div key={s.id} className="py-2 flex justify-between">
                <span>{s.name}</span>
                <span className="font-mono text-xs text-[#54635B]">{formatTSh(s.defaultAmount)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Dropdown Options Configurator */}
      <section className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Add Dropdown Option</h2>
        <form onSubmit={addDropdown} className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <select className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-xs" value={newDropdown.groupKey} onChange={(e) => setNewDropdown({ ...newDropdown, groupKey: e.target.value })}>
            <option value="expense_category">Expense Category</option>
            <option value="referral_source">Referral Source</option>
            <option value="payment_method">Payment Method</option>
            <option value="marital_status">Marital Status</option>
            <option value="service_category">Service Category</option>
          </select>
          <input required placeholder="Value" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={newDropdown.value} onChange={(e) => setNewDropdown({ ...newDropdown, value: e.target.value })} />
          <input required placeholder="Label (EN)" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={newDropdown.labelEn} onChange={(e) => setNewDropdown({ ...newDropdown, labelEn: e.target.value })} />
          <input required placeholder="Label (SW)" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={newDropdown.labelSw} onChange={(e) => setNewDropdown({ ...newDropdown, labelSw: e.target.value })} />
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#245440] text-white text-sm font-medium">Add</button>
        </form>
      </section>

      {/* Central RBAC Permission Matrix */}
      {matrix && (
        <section className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold">Role Permission Matrix (Deny-by-Default)</h2>
              <p className="text-xs text-[#54635B]">Changes are enforced immediately on every protected API route.</p>
            </div>
            <select
              value={selectedRoleId ?? ''}
              onChange={(e) => setSelectedRoleId(Number(e.target.value))}
              className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm"
            >
              {matrix.roles.map((r) => <option key={r.id} value={r.id}>{r.nameEn} ({r.nameSw})</option>)}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-[#E1E5DF] text-[#54635B]">
                <tr>
                  <th className="py-2 pr-4 text-left">Module</th>
                  {actionsList.map((a) => <th key={a} className="py-2 px-2 text-center capitalize">{a}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E5DF]">
                {modulesList.map((mod) => (
                  <tr key={mod}>
                    <td className="py-2 pr-4 font-medium">{mod.replace(/_/g, ' ')}</td>
                    {actionsList.map((act) => {
                      const perm = matrix.permissions.find((p) => p.module === mod && p.action === act);
                      if (!perm || !selectedRoleId) return <td key={act} />;
                      const rp = matrix.rolePermissions.find((x) => x.roleId === selectedRoleId && x.permissionId === perm.id);
                      const checked = Boolean(rp?.allowed);
                      return (
                        <td key={act} className="py-2 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => togglePerm(selectedRoleId, perm.id, e.target.checked)}
                            className="w-4 h-4 accent-[#245440]"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Unresolved Requirements Register */}
      {unresolvedList.length > 0 && (
        <section className="rounded-xl border border-[#9A7B3E]/40 bg-[#F9F3E6]/50 p-6 space-y-3">
          <h2 className="font-serif text-2xl font-semibold">Unresolved Requirements Register</h2>
          <p className="text-xs text-[#54635B]">Items intentionally left open for official confirmation (safe defaults applied).</p>
          <div className="divide-y divide-[#E1E5DF] text-sm">
            {unresolvedList.map((item) => (
              <div key={item.id} className="py-3 space-y-1">
                <div className="font-medium text-[#1B241F]">{item.id}. {lang === 'en' ? item.questionEn : item.questionSw}</div>
                <div className="text-xs text-[#54635B]">Safe default: {item.defaultApplied}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
