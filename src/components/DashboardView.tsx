import React, { useEffect, useState } from 'react';
import { Calendar, ArrowUpRight, AlertCircle } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { SCRIPTURE_ENCOURAGEMENTS, type Lang } from '../shared/constants.ts';
import { formatTSh, StatusText } from './PortalUI.tsx';

export interface StaffUser {
  id: number;
  email: string;
  fullName: string;
  username: string;
  status: string;
  preferredLang: string;
  roleId: number | null;
  roleCode: string | null;
  roleNameEn: string | null;
  roleNameSw: string | null;
  permissions: string[];
}

export function DashboardView({
  staff,
  lang,
  onNavigate,
}: {
  staff: StaffUser;
  lang: Lang;
  onNavigate: (tab: string) => void;
}) {
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const dayVerse = SCRIPTURE_ENCOURAGEMENTS[new Date().getDate() % SCRIPTURE_ENCOURAGEMENTS.length];

  useEffect(() => {
    let active = true;
    setLoading(true);
    authFetch('/api/dashboard')
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Could not load dashboard.');
        if (active) setData(json);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-xl bg-[#E1E5DF]/60" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-28 rounded-xl bg-[#E1E5DF]/60" />)}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-xl border border-[#A62E2E]/30 bg-[#FBECEC] text-sm text-[#A62E2E]">
        {error}
      </div>
    );
  }

  const isCoordinator = staff.roleCode === 'coordinator';
  const isAdmin = staff.roleCode === 'administrator';

  return (
    <div className="space-y-8">
      {/* Gentle Spiritual Greeting */}
      <div className="rounded-xl border border-[#E1E5DF] bg-white px-6 py-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-xs text-[#54635B]">
            <span>{lang === 'en' ? staff.roleNameEn : staff.roleNameSw}</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{new Date().toLocaleDateString(lang === 'sw' ? 'sw-TZ' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1B241F]">
            {lang === 'en' ? `Peace be with you, ${staff.fullName}` : `Amani iwe nawe, ${staff.fullName}`}
          </h1>
          <p className="font-serif italic text-base text-[#54635B] max-w-2xl">
            “{lang === 'en' ? dayVerse.en : dayVerse.sw}” — <span className="text-[#9A7B3E] not-italic font-sans text-xs">{dayVerse.ref}</span>
          </p>
        </div>

        {/* IMPORTANT: Coordinator must NEVER have a general Add Record action */}
        {!isCoordinator && staff.permissions.includes('patients:create') && (
          <button
            type="button"
            onClick={() => onNavigate('patients')}
            className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#245440] text-white text-sm font-medium hover:bg-[#1A3E2F] transition-colors whitespace-nowrap shrink-0 self-start lg:self-center"
          >
            {lang === 'en' ? 'Register Patient' : 'Sajili Mgonjwa'}
          </button>
        )}
      </div>

      {/* Admin Alerts */}
      {isAdmin && data?.alerts && (data.alerts.pendingStaffAccounts > 0 || data.alerts.pendingPatientEdits > 0) && (
        <div className="rounded-xl border border-[#9A6316]/30 bg-[#FDF5E7] px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-sm text-[#1B241F]">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#9A6316] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              {data.alerts.pendingStaffAccounts > 0 && (
                <p>
                  <strong className="tabular-nums">{data.alerts.pendingStaffAccounts}</strong>{' '}
                  {lang === 'en' ? 'staff account(s) awaiting role assignment.' : 'akaunti za wafanyakazi zinazongoja kupangiwa jukumu.'}
                </p>
              )}
              {data.alerts.pendingPatientEdits > 0 && (
                <p>
                  <strong className="tabular-nums">{data.alerts.pendingPatientEdits}</strong>{' '}
                  {lang === 'en' ? 'formal patient edit request(s) awaiting approval.' : 'maombi ya kubadilisha taarifa rasmi za mgonjwa.'}
                </p>
              )}
            </div>
          </div>
          <div className="flex gap-3">
            {data.alerts.pendingStaffAccounts > 0 && (
              <button onClick={() => onNavigate('staff')} className="text-xs font-medium text-[#245440] underline">
                {lang === 'en' ? 'Review Staff' : 'Kagua Wafanyakazi'}
              </button>
            )}
            {data.alerts.pendingPatientEdits > 0 && (
              <button onClick={() => onNavigate('patients')} className="text-xs font-medium text-[#245440] underline">
                {lang === 'en' ? 'Review Edits' : 'Kagua Maombi'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary KPI Grid — Role Sensitive */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {data?.patients && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Total Patients' : 'Jumla ya Wagonjwa'}</div>
            <div className="font-mono text-2xl font-medium tabular-nums text-[#1B241F]">
              {data.patients.totalPatients}
            </div>
            <div className="text-xs text-[#75837B] tabular-nums">
              {data.patients.activePatients} {lang === 'en' ? 'active' : 'hai'} · {data.patients.newThisMonth} {lang === 'en' ? 'this month' : 'mwezi huu'}
            </div>
          </div>
        )}

        {data?.payments && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Total Payments Received' : 'Jumla ya Malipo'}</div>
            <div className="font-mono text-2xl font-medium tabular-nums text-[#1E6B47]">
              {formatTSh(data.payments.totalReceived)}
            </div>
            <div className="text-xs text-[#75837B] tabular-nums">
              {data.payments.paymentCount} {lang === 'en' ? 'receipts recorded' : 'risiti zilizorekodiwa'}
            </div>
          </div>
        )}

        {/* HANDWRITTEN CORRECTION: Prominently display Outstanding Patient Balance on Dashboard */}
        {data?.payments && (
          <div className="rounded-xl border border-[#9A7B3E]/40 bg-[#F9F3E6]/60 p-5 space-y-2">
            <div className="text-xs font-medium text-[#7A5E29]">
              {lang === 'en' ? 'Outstanding Patient Balance' : 'Jumla ya Madeni ya Wagonjwa'}
            </div>
            <div className="font-mono text-2xl font-medium tabular-nums text-[#1B241F]">
              {formatTSh(data.payments.totalOutstanding)}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#245440] hover:underline"
            >
              <span>{lang === 'en' ? 'View balances' : 'Angalia madeni'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {data?.expenses && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Pending Expense Approvals' : 'Matumizi Yanayosubiri'}</div>
            <div className="font-mono text-2xl font-medium tabular-nums text-[#9A6316]">
              {data.expenses.pendingCount}
            </div>
            <div className="text-xs text-[#75837B] tabular-nums">
              {formatTSh(data.expenses.pendingAmount)}
            </div>
          </div>
        )}

        {data?.cashHandovers && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Cash Handover Summary' : 'Mapokezi ya Fedha'}</div>
            <div className="font-mono text-xl font-medium tabular-nums text-[#1B241F]">
              {formatTSh(data.cashHandovers.totalHandedOver)}
            </div>
            <div className="text-xs text-[#75837B] tabular-nums">
              {data.cashHandovers.pendingCount} {lang === 'en' ? 'awaiting count' : 'zinasubiri'} · {data.cashHandovers.discrepancyCount} {lang === 'en' ? 'discrepancies' : 'tofauti'}
            </div>
          </div>
        )}

        {data?.expenses && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Approved vs Rejected Expenses' : 'Matumizi Yaliyoidhinishwa'}</div>
            <div className="font-mono text-xl font-medium tabular-nums text-[#1B241F]">
              {formatTSh(data.expenses.approvedAmount)}
            </div>
            <div className="text-xs text-[#75837B] tabular-nums">
              {data.expenses.approvedCount} {lang === 'en' ? 'approved' : 'ndiyo'} · {data.expenses.rejectedCount} {lang === 'en' ? 'rejected' : 'hapana'}
            </div>
          </div>
        )}

        {data?.patientFeedback && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Patient Feedback' : 'Maoni ya Wagonjwa'}</div>
            <div className="font-mono text-2xl font-medium tabular-nums text-[#1B241F]">
              {data.patientFeedback.totalCount}
            </div>
            <div className="text-xs text-[#75837B] tabular-nums">
              {lang === 'en' ? 'Hospitality avg' : 'Ukarimu'}: {data.patientFeedback.avgHospitality || '—'} / 4
            </div>
          </div>
        )}

        {data?.collectorFeedback && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Collector Feedback' : 'Maoni ya Aliyemchukua'}</div>
            <div className="font-mono text-2xl font-medium tabular-nums text-[#1B241F]">
              {data.collectorFeedback.totalCount}
            </div>
            <div className="text-xs text-[#75837B] tabular-nums">
              {data.collectorFeedback.coordinatorContactCount} {lang === 'en' ? 'need coordinator contact' : 'wanahitaji Mratibu'}
            </div>
          </div>
        )}
      </div>

      {/* Appointments & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.isArray(data?.upcomingAppointments) && (
          <section className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
                {lang === 'en' ? 'Upcoming Appointments' : 'Miadi Ijayo'}
              </h2>
              <button onClick={() => onNavigate('appointments')} className="text-xs font-medium text-[#245440] hover:underline">
                {lang === 'en' ? 'View all' : 'Ona yote'}
              </button>
            </div>
            {data.upcomingAppointments.length === 0 ? (
              <p className="text-sm text-[#75837B] py-4">
                {lang === 'en' ? 'No upcoming appointments scheduled.' : 'Hakuna miadi iliyopangwa bado.'}
              </p>
            ) : (
              <div className="divide-y divide-[#E1E5DF]">
                {data.upcomingAppointments.map((a: any) => (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#1B241F] truncate">{a.title}</div>
                      <div className="text-xs text-[#54635B]">{a.assignedStaffName}</div>
                    </div>
                    <div className="text-right text-xs font-mono tabular-nums text-[#54635B] shrink-0 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#245440]" />
                      <span>{a.appointmentDate} · {a.appointmentTime}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {Array.isArray(data?.recentActivity) && (
          <section className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
                {lang === 'en' ? 'Recent Activity' : 'Shughuli za Hivi Karibuni'}
              </h2>
              <button onClick={() => onNavigate('audit_logs')} className="text-xs font-medium text-[#245440] hover:underline">
                {lang === 'en' ? 'Full audit trail' : 'Kumbukumbu zote'}
              </button>
            </div>
            {data.recentActivity.length === 0 ? (
              <p className="text-sm text-[#75837B] py-4">
                {lang === 'en' ? 'No recorded events yet.' : 'Hakuna matukio yaliyorekodiwa.'}
              </p>
            ) : (
              <div className="divide-y divide-[#E1E5DF]">
                {data.recentActivity.map((log: any) => (
                  <div key={log.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <div className="min-w-0">
                      <span className="font-medium text-[#1B241F]">{log.userName}</span>
                      <span className="text-[#75837B] mx-1.5">·</span>
                      <span className="text-[#54635B]">{log.action.replace(/_/g, ' ')}</span>
                      {log.recordRef && (
                        <>
                          <span className="text-[#75837B] mx-1.5">·</span>
                          <span className="font-mono text-[#245440]">{log.recordRef}</span>
                        </>
                      )}
                    </div>
                    <StatusText status={log.module} label={log.module.replace(/_/g, ' ')} />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
