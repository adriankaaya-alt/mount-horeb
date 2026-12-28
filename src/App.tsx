import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Calendar,
  FileText,
  Globe,
  Heart,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Receipt,
  Settings,
  ShieldCheck,
  Upload,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type { Lang } from './shared/constants.ts';
import { tr } from './lib/i18n.ts';
import { SanctuaryLanding } from './components/SanctuaryLanding.tsx';
import { MountHorebMark, Toast } from './components/PortalUI.tsx';
import { DashboardView, type StaffUser } from './components/DashboardView.tsx';
import { PatientsModule, type ReferenceData } from './components/PatientsModule.tsx';
import { FinanceModule } from './components/FinanceModule.tsx';
import { CareAndFeedbackModule } from './components/CareAndFeedbackModule.tsx';
import { ReportsAndAdminModule } from './components/ReportsAndAdminModule.tsx';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
const IDLE_WARN_MS = 13 * 60 * 1000; // 13 minutes

const emptyRefs: ReferenceData = { dropdowns: {}, attendants: [], services: [], roles: [] };

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [staff, setStaff] = useState<StaffUser | null>(null);
  const [refs, setRefs] = useState<ReferenceData>(emptyRefs);
  const [lang, setLang] = useState<Lang>('en');
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [idleWarn, setIdleWarn] = useState(false);

  const lastActivityRef = useRef(Date.now());
  const t = tr(lang);

  const showToast = useCallback((message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const loadReferenceData = useCallback(async () => {
    const res = await authFetch('/api/reference');
    if (res.ok) {
      const json = await res.json();
      setRefs(json);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      const res = await authFetch('/api/me');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Authentication failed.');
      const u: StaffUser = json.user;
      setStaff(u);
      if (u.preferredLang === 'sw' || u.preferredLang === 'en') setLang(u.preferredLang);

      if (u.status === 'active') {
        await loadReferenceData();
        // STRICT ROLE LANDING: Spiritual Attendant has NO general dashboard!
        if (u.roleCode === 'spiritual_attendant') {
          setActiveTab('spiritual_care');
        } else if (u.permissions.includes('dashboard:view')) {
          setActiveTab('dashboard');
        } else {
          setActiveTab('patients');
        }
      }
    } catch (err: any) {
      setAuthError(err.message);
      setStaff(null);
    }
  }, [loadReferenceData]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        await loadProfile();
      } else {
        setStaff(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadProfile]);

  // 15-minute inactivity auto-sign-out
  useEffect(() => {
    if (!staff) return;
    const bump = () => {
      lastActivityRef.current = Date.now();
      setIdleWarn(false);
    };
    const events = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));
    const timer = setInterval(() => {
      const idle = Date.now() - lastActivityRef.current;
      if (idle >= IDLE_TIMEOUT_MS) {
        logOut();
        setStaff(null);
      } else if (idle >= IDLE_WARN_MS) {
        setIdleWarn(true);
      }
    }, 15_000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      clearInterval(timer);
    };
  }, [staff]);

  async function handleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setAuthError(err?.message || 'Unable to sign in.');
      }
    } finally {
      setSigningIn(false);
    }
  }

  async function handleToggleLang() {
    const next: Lang = lang === 'en' ? 'sw' : 'en';
    setLang(next);
    if (staff) {
      await authFetch('/api/me/lang', { method: 'PATCH', body: JSON.stringify({ lang: next }) }).catch(() => {});
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F8F6] text-[#245440]">
        <MountHorebMark className="w-12 h-12 animate-pulse" />
      </div>
    );
  }

  if (!staff) {
    return (
      <SanctuaryLanding
        lang={lang}
        onToggleLang={handleToggleLang}
        onSignIn={handleSignIn}
        signingIn={signingIn}
        error={authError}
      />
    );
  }

  // Pending or Suspended gate
  if (staff.status !== 'active' || !staff.roleCode) {
    const isSusp = staff.status === 'suspended';
    return (
      <div className="min-h-screen flex flex-col items-center justify-center sanctuary-horizon px-6 py-12">
        <div className="max-w-md w-full rounded-2xl border border-[#E1E5DF] bg-white p-8 text-center space-y-5">
          <MountHorebMark className="w-14 h-14 text-[#245440] mx-auto" />
          <h1 className="font-serif text-3xl font-semibold text-[#1B241F]">
            {isSusp ? t.suspendedTitle : t.pendingAccountTitle}
          </h1>
          <p className="text-sm text-[#54635B] leading-relaxed">
            {isSusp ? t.suspendedBody : t.pendingAccountBody}
          </p>
          <div className="text-xs font-mono text-[#75837B]">{staff.email}</div>
          <div className="flex justify-center gap-3 pt-2">
            <button onClick={loadProfile} className="px-4 py-2 rounded-lg bg-[#245440] text-white text-sm font-medium">
              {t.actions.refresh}
            </button>
            <button onClick={() => logOut()} className="px-4 py-2 rounded-lg border border-[#CBD3C8] text-sm">
              {t.signOut}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const has = (perm: string) => staff.permissions.includes(perm);
  const isSpiritual = staff.roleCode === 'spiritual_attendant';

  const navItems: Array<{ id: string; label: string; group: string; icon: React.ReactNode; show: boolean }> = [
    { id: 'dashboard', label: t.nav.dashboard, group: t.groups.overview, icon: <LayoutDashboard className="w-4 h-4" />, show: !isSpiritual && has('dashboard:view') },
    { id: 'patients', label: t.nav.patients, group: t.groups.care, icon: <Users className="w-4 h-4" />, show: !isSpiritual && has('patients:view') && staff.roleCode !== 'coordinator' },
    { id: 'spiritual_care', label: t.nav.spiritual_care, group: t.groups.care, icon: <Heart className="w-4 h-4" />, show: has('spiritual_care:view') },
    { id: 'appointments', label: t.nav.appointments, group: t.groups.care, icon: <Calendar className="w-4 h-4" />, show: has('appointments:view') },
    { id: 'payments', label: t.nav.payments, group: t.groups.finance, icon: <Wallet className="w-4 h-4" />, show: has('payments:view') },
    { id: 'cash_handovers', label: t.nav.cash_handovers, group: t.groups.finance, icon: <Receipt className="w-4 h-4" />, show: has('cash_handovers:view') },
    { id: 'expenses', label: t.nav.expenses, group: t.groups.finance, icon: <FileText className="w-4 h-4" />, show: has('expenses:view') },
    { id: 'patient_feedback', label: t.nav.patient_feedback, group: t.groups.feedback, icon: <MessageSquare className="w-4 h-4" />, show: has('patient_feedback:view') },
    { id: 'collector_feedback', label: t.nav.collector_feedback, group: t.groups.feedback, icon: <MessageSquare className="w-4 h-4" />, show: has('collector_feedback:view') },
    { id: 'reports', label: t.nav.reports, group: t.groups.admin, icon: <FileText className="w-4 h-4" />, show: has('reports:view') },
    { id: 'attendants', label: t.nav.attendants, group: t.groups.admin, icon: <UserCheck className="w-4 h-4" />, show: staff.roleCode === 'administrator' },
    { id: 'staff', label: t.nav.staff, group: t.groups.admin, icon: <Users className="w-4 h-4" />, show: has('staff:view') },
    { id: 'audit_logs', label: t.nav.audit_logs, group: t.groups.admin, icon: <History className="w-4 h-4" />, show: has('audit_logs:view') },
    { id: 'migrations', label: t.nav.migrations, group: t.groups.admin, icon: <Upload className="w-4 h-4" />, show: has('migrations:view') },
    { id: 'backups', label: t.nav.backups, group: t.groups.admin, icon: <ShieldCheck className="w-4 h-4" />, show: has('backups:view') },
    { id: 'settings', label: t.nav.settings, group: t.groups.admin, icon: <Settings className="w-4 h-4" />, show: has('settings:view') },
  ].filter((n) => n.show);

  const groupedNav = navItems.reduce((acc: Record<string, typeof navItems>, item) => {
    acc[item.group] = acc[item.group] || [];
    acc[item.group].push(item);
    return acc;
  }, {});

  const currentNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? t.brand;

  return (
    <div className="min-h-screen flex bg-[#F7F8F6] text-[#1B241F]">
      {/* Desktop Sidebar (Windows / Large screens) */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[#E1E5DF] bg-white sticky top-0 h-screen">
        <div className="px-5 py-5 border-b border-[#E1E5DF] flex items-center gap-3">
          <MountHorebMark className="w-8 h-8 text-[#245440] shrink-0" />
          <div className="min-w-0">
            <div className="font-serif text-xl font-semibold leading-none text-[#1B241F] truncate">{t.brand}</div>
            <div className="text-[11px] text-[#75837B] mt-1 truncate">{lang === 'en' ? staff.roleNameEn : staff.roleNameSw}</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {Object.entries(groupedNav).map(([group, items]) => (
            <div key={group} className="space-y-1">
              <div className="px-3 text-[11px] font-medium text-[#75837B] mb-1">{group}</div>
              {items.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full min-h-[38px] flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors text-left ${
                      active
                        ? 'bg-[#EBF3EE] text-[#1A3E2F] font-medium'
                        : 'text-[#54635B] hover:bg-[#F7F8F6] hover:text-[#1B241F]'
                    }`}
                  >
                    <span className={active ? 'text-[#245440]' : 'text-[#75837B]'}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-[#E1E5DF] space-y-2">
          <button
            type="button"
            onClick={handleToggleLang}
            className="w-full min-h-[36px] flex items-center justify-between px-3 rounded-lg border border-[#E1E5DF] text-xs font-medium text-[#54635B] hover:bg-[#F7F8F6]"
          >
            <span className="inline-flex items-center gap-2"><Globe className="w-3.5 h-3.5" /> {t.langSwitch}</span>
          </button>
          <button
            type="button"
            onClick={() => logOut()}
            className="w-full min-h-[36px] flex items-center gap-2 px-3 rounded-lg text-xs text-[#54635B] hover:bg-[#FBECEC] hover:text-[#A62E2E]"
          >
            <LogOut className="w-3.5 h-3.5" /> {t.signOut}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer (Android) */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/30" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-[#E1E5DF] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MountHorebMark className="w-7 h-7 text-[#245440]" />
                <span className="font-serif text-xl font-semibold">{t.brand}</span>
              </div>
              <button onClick={() => setDrawerOpen(false)} aria-label="Close menu"><X className="w-5 h-5" /></button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
              {Object.entries(groupedNav).map(([group, items]) => (
                <div key={group} className="space-y-1">
                  <div className="px-3 text-[11px] font-medium text-[#75837B]">{group}</div>
                  {items.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => { setActiveTab(item.id); setDrawerOpen(false); }}
                      className={`w-full min-h-[44px] flex items-center gap-3 px-3 rounded-lg text-sm ${
                        activeTab === item.id ? 'bg-[#EBF3EE] text-[#1A3E2F] font-medium' : 'text-[#54635B]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ))}
            </nav>
            <div className="p-4 border-t border-[#E1E5DF] flex gap-2">
              <button onClick={handleToggleLang} className="flex-1 min-h-[42px] rounded-lg border border-[#CBD3C8] text-xs font-medium">{t.langSwitch}</button>
              <button onClick={() => logOut()} className="flex-1 min-h-[42px] rounded-lg border border-[#A62E2E]/30 text-xs font-medium text-[#A62E2E]">{t.signOut}</button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-[#E1E5DF] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setDrawerOpen(true)} className="lg:hidden p-2 -ml-2 text-[#1B241F]" aria-label="Open menu">
              <Menu className="w-5 h-5" />
            </button>
            <div className="font-serif text-xl sm:text-2xl font-semibold text-[#1B241F] truncate">
              {currentNavLabel}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#54635B] shrink-0">
            <span className="hidden sm:inline truncate max-w-[180px]">{staff.fullName}</span>
            <button onClick={handleToggleLang} className="lg:hidden px-2.5 py-1 rounded border border-[#CBD3C8] font-medium">
              {lang === 'en' ? 'SW' : 'EN'}
            </button>
          </div>
        </header>

        {idleWarn && (
          <div className="no-print bg-[#FDF5E7] border-b border-[#9A6316]/30 px-6 py-2.5 flex items-center justify-between text-xs text-[#1B241F]">
            <span>{t.timeoutWarn}</span>
            <button onClick={() => { lastActivityRef.current = Date.now(); setIdleWarn(false); }} className="font-medium text-[#245440] underline">
              {t.staySignedIn}
            </button>
          </div>
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-6 pb-24 lg:pb-10">
          {navItems.length === 0 ? (
            <div className="rounded-xl border border-[#E1E5DF] bg-white p-8 text-center space-y-2">
              <h2 className="font-serif text-2xl font-semibold">No Modules Assigned Yet</h2>
              <p className="text-sm text-[#54635B] max-w-md mx-auto">
                Your role ({lang === 'en' ? staff.roleNameEn : staff.roleNameSw}) currently uses deny-by-default permissions until the Administrator confirms your exact duties in Settings.
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && !isSpiritual && (
                <DashboardView staff={staff} lang={lang} onNavigate={setActiveTab} />
              )}
              {activeTab === 'patients' && (
                <PatientsModule staff={staff} lang={lang} refs={refs} onToast={showToast} />
              )}
              {(activeTab === 'payments' || activeTab === 'cash_handovers' || activeTab === 'expenses') && (
                <FinanceModule staff={staff} lang={lang} refs={refs} mode={activeTab} onToast={showToast} />
              )}
              {(activeTab === 'patient_feedback' || activeTab === 'collector_feedback' || activeTab === 'appointments' || activeTab === 'spiritual_care') && (
                <CareAndFeedbackModule staff={staff} lang={lang} refs={refs} mode={activeTab} onToast={showToast} />
              )}
              {(activeTab === 'reports' || activeTab === 'attendants' || activeTab === 'staff' || activeTab === 'audit_logs' || activeTab === 'migrations' || activeTab === 'backups' || activeTab === 'settings') && (
                <ReportsAndAdminModule
                  staff={staff}
                  lang={lang}
                  refs={refs}
                  mode={activeTab}
                  onReloadRefs={loadReferenceData}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>

        {/* Compact Android Bottom Navigation (max 4 primary tabs) */}
        {navItems.length > 0 && (
          <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E1E5DF] grid grid-cols-4 px-1 py-1">
            {navItems.slice(0, 4).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] min-h-[48px] ${
                    active ? 'text-[#245440] font-semibold' : 'text-[#54635B]'
                  }`}
                >
                  {item.icon}
                  <span className="truncate max-w-[74px] mt-0.5">{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
