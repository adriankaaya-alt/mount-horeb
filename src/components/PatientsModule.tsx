import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Search, UserPlus } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { Lang } from '../shared/constants.ts';
import type { StaffUser } from './DashboardView.tsx';
import { EmptyState, formatTSh, StatusText } from './PortalUI.tsx';

export interface ReferenceData {
  dropdowns: Record<string, Array<{ id: number; value: string; labelEn: string; labelSw: string }>>;
  attendants: Array<{ id: number; positionNumber: number; fullName: string; isActive: boolean; notes: string }>;
  services: Array<{ id: number; name: string; description: string; defaultAmount: string }>;
  roles: Array<{ id: number; code: string; nameEn: string; nameSw: string; descriptionEn: string; descriptionSw: string }>;
}

const emptyRegForm = {
  arrivalDate: new Date().toISOString().slice(0, 10),
  arrivalTime: '09:00',
  fullName: '',
  age: '',
  serviceCategory: 'Mwanaume',
  maritalStatus: 'Hajaoa/Hajaolewa',
  phone: '',
  address: '',
  parish: '',
  problemReason: '',
  referredBy: '',
  referralSource: 'Kanisani/Parokiani',
  otherReferralDetails: '',
  spouseName: '',
  spouseAge: '',
  spousePhone: '',
  spouseProblemReason: '',
  receptionStaffName: '',
  assignedAttendantId: '',
  nok1Name: '',
  nok1Relationship: '',
  nok1Phone: '',
  nok1Address: '',
  nok2Name: '',
  nok2Relationship: '',
  nok2Phone: '',
  nok2Address: '',
};

export function PatientsModule({
  staff,
  lang,
  refs,
  initialSubTab = 'list',
  onToast,
}: {
  staff: StaffUser;
  lang: Lang;
  refs: ReferenceData;
  initialSubTab?: 'list' | 'nok' | 'edits';
  onToast: (msg: string, type: 'success' | 'error') => void;
}) {
  const [subTab, setSubTab] = useState<'list' | 'register' | 'nok' | 'edits'>(initialSubTab);
  const [patients, setPatients] = useState<Array<{ id: number; fileNumber: string; fullName: string; receptionStaffName: string }>>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [selectedProfile, setSelectedProfile] = useState<any | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [editReason, setEditReason] = useState('');

  const [regForm, setRegForm] = useState({ ...emptyRegForm, receptionStaffName: staff.fullName });
  const [submitting, setSubmitting] = useState(false);

  const [nokList, setNokList] = useState<any[]>([]);
  const [editingNok, setEditingNok] = useState<any | null>(null);

  const [editRequests, setEditRequests] = useState<any[]>([]);

  const canCreate = staff.permissions.includes('patients:create');
  const canEdit = staff.permissions.includes('patients:edit');
  const canViewNok = staff.permissions.includes('next_of_kin:view');
  const canEditNok = staff.permissions.includes('next_of_kin:edit');
  const canViewEdits = staff.permissions.includes('patient_edits:view') || staff.roleCode === 'administrator';

  const loadPatients = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch(`/api/patients?q=${encodeURIComponent(query)}&page=${page}&limit=25`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setPatients(json.patients);
      setTotal(json.total);
    } catch (e: any) {
      onToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [query, page, onToast]);

  const loadNok = useCallback(async () => {
    try {
      const res = await authFetch('/api/next-of-kin');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNokList(json.nextOfKin);
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }, [onToast]);

  const loadEditRequests = useCallback(async () => {
    try {
      const res = await authFetch('/api/patient-edit-requests');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setEditRequests(json.requests);
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }, [onToast]);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (subTab === 'list') loadPatients();
    if (subTab === 'nok' && canViewNok) loadNok();
    if (subTab === 'edits' && canViewEdits) loadEditRequests();
  }, [subTab, loadPatients, loadNok, loadEditRequests, canViewNok, canViewEdits]);

  async function openProfile(id: number) {
    try {
      const res = await authFetch(`/api/patients/${id}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setSelectedProfile(json);
      setEditMode(false);
      setEditForm(json.patient);
      setEditReason('');
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...regForm,
        age: regForm.age === '' ? null : Number(regForm.age),
        spouseAge: regForm.spouseAge === '' ? null : Number(regForm.spouseAge),
        assignedAttendantId: regForm.assignedAttendantId ? Number(regForm.assignedAttendantId) : null,
      };
      const res = await authFetch('/api/patients', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(`${lang === 'en' ? 'Registered' : 'Amesajiliwa'}: ${json.patient.fileNumber} — ${json.patient.fullName}`, 'success');
      setRegForm({ ...emptyRegForm, receptionStaffName: staff.fullName });
      setSubTab('list');
      loadPatients();
    } catch (e: any) {
      onToast(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProfile) return;
    setSubmitting(true);
    try {
      const payload = {
        fullName: editForm.fullName,
        arrivalDate: editForm.arrivalDate,
        arrivalTime: editForm.arrivalTime,
        age: editForm.age === '' || editForm.age === null ? null : Number(editForm.age),
        serviceCategory: editForm.serviceCategory,
        maritalStatus: editForm.maritalStatus,
        phone: editForm.phone,
        address: editForm.address,
        parish: editForm.parish,
        problemReason: editForm.problemReason,
        referredBy: editForm.referredBy,
        referralSource: editForm.referralSource,
        otherReferralDetails: editForm.otherReferralDetails,
        editReason,
      };
      const res = await authFetch(`/api/patients/${selectedProfile.patient.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      if (json.approvalRequired) {
        onToast(json.message, 'success');
        setEditMode(false);
        openProfile(selectedProfile.patient.id);
      } else {
        onToast(lang === 'en' ? 'Patient record updated.' : 'Taarifa za mgonjwa zimesasishwa.', 'success');
        setEditMode(false);
        openProfile(selectedProfile.patient.id);
      }
    } catch (e: any) {
      onToast(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveNok(e: React.FormEvent) {
    e.preventDefault();
    if (!editingNok) return;
    try {
      const res = await authFetch(`/api/next-of-kin/${editingNok.patientId}`, {
        method: 'PUT',
        body: JSON.stringify({
          nok1Name: editingNok.nok1Name ?? '',
          nok1Relationship: editingNok.nok1Relationship ?? '',
          nok1Phone: editingNok.nok1Phone ?? '',
          nok1Address: editingNok.nok1Address ?? '',
          nok2Name: editingNok.nok2Name ?? '',
          nok2Relationship: editingNok.nok2Relationship ?? '',
          nok2Phone: editingNok.nok2Phone ?? '',
          nok2Address: editingNok.nok2Address ?? '',
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Next of Kin updated.' : 'Ndugu wa karibu wamehifadhiwa.', 'success');
      setEditingNok(null);
      loadNok();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function decideEditRequest(id: number, decision: 'approved' | 'rejected') {
    try {
      const res = await authFetch(`/api/patient-edit-requests/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(decision === 'approved' ? 'Edit request approved & applied.' : 'Edit request rejected.', 'success');
      loadEditRequests();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  const serviceCats = refs.dropdowns['service_category'] ?? [];
  const maritals = refs.dropdowns['marital_status'] ?? [];
  const referrals = refs.dropdowns['referral_source'] ?? [];
  const activeAttendants = refs.attendants.filter((a) => a.fullName && a.isActive);

  // Patient Profile Drilldown
  if (selectedProfile) {
    const p = selectedProfile.patient;
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setSelectedProfile(null)}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#245440] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'en' ? 'Back to patient list' : 'Rudi kwenye orodha'}</span>
          </button>
          {canEdit && !editMode && (
            <button
              type="button"
              onClick={() => setEditMode(true)}
              className="px-4 py-2 rounded-lg border border-[#CBD3C8] bg-white text-sm font-medium text-[#1B241F] hover:bg-[#F1F4F0]"
            >
              {lang === 'en' ? 'Edit Patient Details' : 'Hariri Taarifa'}
            </button>
          )}
        </div>

        <div className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E1E5DF] pb-4">
            <div>
              <div className="font-mono text-sm text-[#245440] tabular-nums">{p.fileNumber}</div>
              <h2 className="font-serif text-3xl font-semibold text-[#1B241F] mt-0.5">{p.fullName}</h2>
              <p className="text-xs text-[#54635B] mt-1">
                {p.serviceCategory} · {p.maritalStatus || '—'} · {lang === 'en' ? 'Arrived' : 'Aliwasili'}: {p.arrivalDate} {p.arrivalTime}
              </p>
            </div>
            <StatusText status={p.status} />
          </div>

          {editMode ? (
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="p-3.5 rounded-lg bg-[#FDF5E7] border border-[#9A6316]/30 text-xs text-[#1B241F]">
                {lang === 'en'
                  ? 'Formal identifiers (Name, Arrival Date, Age, Service Category, Marital Status) require approval for non-administrators. The original record remains unchanged until approved.'
                  : 'Mabadiliko ya taarifa rasmi (Jina, Tarehe, Umri, Kundi, Hali ya Ndoa) yanahitaji kibali kabla ya kubadilisha rekodi ya awali.'}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="text-xs text-[#54635B] space-y-1 block">
                  <span>{lang === 'en' ? 'Full Name' : 'Jina Kamili'}</span>
                  <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={editForm.fullName ?? ''} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} required />
                </label>
                <label className="text-xs text-[#54635B] space-y-1 block">
                  <span>{lang === 'en' ? 'Phone' : 'Simu'}</span>
                  <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={editForm.phone ?? ''} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
                </label>
                <label className="text-xs text-[#54635B] space-y-1 block">
                  <span>{lang === 'en' ? 'Age' : 'Umri'}</span>
                  <input type="number" className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={editForm.age ?? ''} onChange={(e) => setEditForm({ ...editForm, age: e.target.value })} />
                </label>
                <label className="text-xs text-[#54635B] space-y-1 block">
                  <span>{lang === 'en' ? 'Address' : 'Makazi'}</span>
                  <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={editForm.address ?? ''} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} />
                </label>
                <label className="text-xs text-[#54635B] space-y-1 block">
                  <span>{lang === 'en' ? 'Parish / Sub-parish' : 'Parokia / Kigango'}</span>
                  <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={editForm.parish ?? ''} onChange={(e) => setEditForm({ ...editForm, parish: e.target.value })} />
                </label>
                <label className="text-xs text-[#54635B] space-y-1 block">
                  <span>{lang === 'en' ? 'Reason for edit' : 'Sababu ya mabadiliko'}</span>
                  <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="Optional note" />
                </label>
              </div>
              <div className="flex gap-3">
                <button type="submit" disabled={submitting} className="px-5 py-2.5 rounded-lg bg-[#245440] text-white text-sm font-medium">
                  {lang === 'en' ? 'Save / Submit Request' : 'Hifadhi / Tuma Ombi'}
                </button>
                <button type="button" onClick={() => setEditMode(false)} className="px-4 py-2.5 rounded-lg border border-[#CBD3C8] text-sm">
                  {lang === 'en' ? 'Cancel' : 'Ghairi'}
                </button>
              </div>
            </form>
          ) : (
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 text-sm">
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Phone' : 'Simu'}</dt><dd className="text-[#1B241F]">{p.phone || '—'}</dd></div>
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Age' : 'Umri'}</dt><dd className="tabular-nums text-[#1B241F]">{p.age ?? '—'}</dd></div>
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Address' : 'Makazi'}</dt><dd className="text-[#1B241F]">{p.address || '—'}</dd></div>
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Parish' : 'Parokia'}</dt><dd className="text-[#1B241F]">{p.parish || '—'}</dd></div>
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Referred By' : 'Aliyemleta/Muelekeza'}</dt><dd className="text-[#1B241F]">{p.referredBy || '—'}</dd></div>
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'How Learned' : 'Alisikiaje'}</dt><dd className="text-[#1B241F]">{p.referralSource || '—'} {p.otherReferralDetails ? `(${p.otherReferralDetails})` : ''}</dd></div>
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Reception Staff' : 'Afisa Mapokezi'}</dt><dd className="text-[#1B241F]">{p.receptionStaffName || '—'}</dd></div>
              <div><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Assigned Attendant' : 'Mhudumu Aliyepewa'}</dt><dd className="text-[#1B241F]">{selectedProfile.assignedAttendant?.fullName || '—'}</dd></div>
              <div className="sm:col-span-2 lg:col-span-3"><dt className="text-xs text-[#75837B]">{lang === 'en' ? 'Reason for Visit' : 'Sababu / Tatizo'}</dt><dd className="text-[#1B241F]">{p.problemReason || '—'}</dd></div>
              {p.spouseName && (
                <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-[#E1E5DF]">
                  <div className="text-xs font-medium text-[#245440] mb-1">{lang === 'en' ? 'Spouse Details' : 'Taarifa za Mwenza'}</div>
                  <p className="text-sm text-[#1B241F]">{p.spouseName} · {p.spouseAge ?? '—'} · {p.spousePhone || '—'} — {p.spouseProblemReason || ''}</p>
                </div>
              )}
            </dl>
          )}
        </div>

        {/* Next of Kin (2 records) */}
        {selectedProfile.nextOfKin && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-3">
            <h3 className="font-serif text-xl font-semibold text-[#1B241F]">{lang === 'en' ? 'Next of Kin' : 'Ndugu wa Karibu'}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div>
                <div className="text-xs text-[#75837B] mb-1">1. {selectedProfile.nextOfKin.nok1Relationship || 'Primary'}</div>
                <div className="font-medium text-[#1B241F]">{selectedProfile.nextOfKin.nok1Name || '—'}</div>
                <div className="text-[#54635B]">{selectedProfile.nextOfKin.nok1Phone} · {selectedProfile.nextOfKin.nok1Address}</div>
              </div>
              <div>
                <div className="text-xs text-[#75837B] mb-1">2. {selectedProfile.nextOfKin.nok2Relationship || 'Secondary'}</div>
                <div className="font-medium text-[#1B241F]">{selectedProfile.nextOfKin.nok2Name || '—'}</div>
                <div className="text-[#54635B]">{selectedProfile.nextOfKin.nok2Phone} · {selectedProfile.nextOfKin.nok2Address}</div>
              </div>
            </div>
          </div>
        )}

        {/* Payment History */}
        {Array.isArray(selectedProfile.payments) && selectedProfile.payments.length > 0 && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-3">
            <h3 className="font-serif text-xl font-semibold text-[#1B241F]">{lang === 'en' ? 'Payment History' : 'Historia ya Malipo'}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-[#54635B] border-b border-[#E1E5DF]">
                  <tr>
                    <th className="py-2 text-left">{lang === 'en' ? 'Date' : 'Tarehe'}</th>
                    <th className="py-2 text-left">{lang === 'en' ? 'Service' : 'Huduma'}</th>
                    <th className="py-2 text-left">{lang === 'en' ? 'Receipt' : 'Risiti'}</th>
                    <th className="py-2 text-right">{lang === 'en' ? 'Required' : 'Inayotakiwa'}</th>
                    <th className="py-2 text-right">{lang === 'en' ? 'Received' : 'Imepokelewa'}</th>
                    <th className="py-2 text-right">{lang === 'en' ? 'Balance' : 'Salio'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E5DF]">
                  {selectedProfile.payments.map((pay: any) => (
                    <tr key={pay.id}>
                      <td className="py-2.5 font-mono text-xs tabular-nums">{pay.paymentDate}</td>
                      <td className="py-2.5">{pay.serviceProvided}</td>
                      <td className="py-2.5 font-mono text-xs">{pay.receiptNumber}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formatTSh(pay.amountRequired)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#1E6B47]">{formatTSh(pay.amountReceived)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#9A6316]">{formatTSh(pay.outstandingBalance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E9EDE7]">
          <button type="button" onClick={() => setSubTab('list')} className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${subTab === 'list' ? 'bg-white text-[#1B241F] shadow-sm' : 'text-[#54635B]'}`}>
            {lang === 'en' ? 'Patient List' : 'Orodha ya Wagonjwa'}
          </button>
          {canCreate && (
            <button type="button" onClick={() => setSubTab('register')} className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${subTab === 'register' ? 'bg-white text-[#1B241F] shadow-sm' : 'text-[#54635B]'}`}>
              {lang === 'en' ? 'Register Patient' : 'Sajili Mgonjwa'}
            </button>
          )}
          {canViewNok && (
            <button type="button" onClick={() => setSubTab('nok')} className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${subTab === 'nok' ? 'bg-white text-[#1B241F] shadow-sm' : 'text-[#54635B]'}`}>
              {lang === 'en' ? 'Next of Kin' : 'Ndugu wa Karibu'}
            </button>
          )}
          {canViewEdits && (
            <button type="button" onClick={() => setSubTab('edits')} className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${subTab === 'edits' ? 'bg-white text-[#1B241F] shadow-sm' : 'text-[#54635B]'}`}>
              {lang === 'en' ? 'Edit Approvals' : 'Idhini za Marekebisho'}
            </button>
          )}
        </div>
      </div>

      {/* Main Patient List: STRICTLY displays ONLY File Number, Patient Name, Reception Staff Member */}
      {subTab === 'list' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#75837B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(1); }}
                placeholder={lang === 'en' ? 'Search file number, name, or reception...' : 'Tafuta namba ya faili, jina, au mapokezi...'}
                className="w-full min-h-[42px] pl-9 pr-3 rounded-lg border border-[#CBD3C8] bg-white text-sm"
              />
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={() => setSubTab('register')}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-[#245440] text-white text-sm font-medium hover:bg-[#1A3E2F]"
              >
                <UserPlus className="w-4 h-4" />
                <span>{lang === 'en' ? 'Register Patient' : 'Sajili Mgonjwa'}</span>
              </button>
            )}
          </div>

          {!loading && patients.length === 0 ? (
            <EmptyState
              title={lang === 'en' ? 'No patients registered yet' : 'Hakuna wagonjwa waliosajiliwa bado'}
              description={lang === 'en' ? 'Patient records start sequentially from MH-0001 and are stored securely in PostgreSQL.' : 'Rekodi za wagonjwa huanza kwa mfuatano MH-0001 katika hifadhidata ya pamoja.'}
              action={canCreate ? (
                <button onClick={() => setSubTab('register')} className="px-5 py-2.5 rounded-lg bg-[#245440] text-white text-sm font-medium">
                  {lang === 'en' ? 'Register First Patient' : 'Sajili Mgonjwa wa Kwanza'}
                </button>
              ) : undefined}
            />
          ) : (
            <div className="rounded-xl border border-[#E1E5DF] bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[#F7F8F6] text-xs font-medium text-[#54635B] border-b border-[#E1E5DF]">
                    <tr>
                      <th className="py-3 px-5 text-left">{lang === 'en' ? 'Patient File Number' : 'Namba ya Faili'}</th>
                      <th className="py-3 px-5 text-left">{lang === 'en' ? 'Patient Name' : 'Jina la Mgonjwa'}</th>
                      <th className="py-3 px-5 text-left">{lang === 'en' ? 'Reception Staff Member' : 'Afisa Mapokezi'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E5DF]">
                    {patients.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => openProfile(p.id)}
                        className="hover:bg-[#F7F8F6] cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-5 font-mono text-xs text-[#245440] tabular-nums">{p.fileNumber}</td>
                        <td className="py-3.5 px-5 font-medium text-[#1B241F]">{p.fullName}</td>
                        <td className="py-3.5 px-5 text-[#54635B]">{p.receptionStaffName || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {total > 25 && (
                <div className="px-5 py-3 border-t border-[#E1E5DF] flex items-center justify-between text-xs text-[#54635B]">
                  <span className="tabular-nums">{total} {lang === 'en' ? 'total records' : 'jumla'}</span>
                  <div className="flex gap-2">
                    <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded border border-[#CBD3C8] disabled:opacity-40">Prev</button>
                    <button disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded border border-[#CBD3C8] disabled:opacity-40">Next</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Full Patient Registration Form */}
      {subTab === 'register' && canCreate && (
        <form onSubmit={handleRegister} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-6">
          <div>
            <h2 className="font-serif text-3xl font-semibold text-[#1B241F]">
              {lang === 'en' ? 'Patient Registration' : 'Usajili wa Mgonjwa'}
            </h2>
            <p className="text-xs text-[#54635B] mt-1">
              {lang === 'en' ? 'File number (MH-XXXX) is assigned sequentially and safely on save.' : 'Namba ya faili (MH-XXXX) itatengenezwa kiotomatiki kwa usalama.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Full Patient Name *' : 'Jina Kamili la Mgonjwa *'}</span>
              <input required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.fullName} onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Arrival Date *' : 'Tarehe ya Kufika *'}</span>
              <input type="date" required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.arrivalDate} onChange={(e) => setRegForm({ ...regForm, arrivalDate: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Arrival Time' : 'Muda wa Kufika'}</span>
              <input type="time" className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.arrivalTime} onChange={(e) => setRegForm({ ...regForm, arrivalTime: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Age' : 'Umri'}</span>
              <input type="number" min={0} max={130} className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.age} onChange={(e) => setRegForm({ ...regForm, age: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Service Category *' : 'Kundi la Huduma *'}</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm bg-white text-[#1B241F]" value={regForm.serviceCategory} onChange={(e) => setRegForm({ ...regForm, serviceCategory: e.target.value })}>
                {serviceCats.map((o) => <option key={o.value} value={o.value}>{lang === 'en' ? o.labelEn : o.labelSw}</option>)}
              </select>
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Marital Status' : 'Hali ya Ndoa'}</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm bg-white text-[#1B241F]" value={regForm.maritalStatus} onChange={(e) => setRegForm({ ...regForm, maritalStatus: e.target.value })}>
                {maritals.map((o) => <option key={o.value} value={o.value}>{lang === 'en' ? o.labelEn : o.labelSw}</option>)}
              </select>
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Phone Number' : 'Namba ya Simu'}</span>
              <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Address / Residence' : 'Anuani / Makazi'}</span>
              <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.address} onChange={(e) => setRegForm({ ...regForm, address: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Parish / Sub-parish' : 'Parokia / Kigango'}</span>
              <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.parish} onChange={(e) => setRegForm({ ...regForm, parish: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Person Who Referred / Sent Patient' : 'Aliyemleta / Aliyemwelekeza'}</span>
              <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.referredBy} onChange={(e) => setRegForm({ ...regForm, referredBy: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'How Learned About Mount Horeb' : 'Alisikiaje Kuhusu Mount Horeb'}</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm bg-white text-[#1B241F]" value={regForm.referralSource} onChange={(e) => setRegForm({ ...regForm, referralSource: e.target.value })}>
                {referrals.map((o) => <option key={o.value} value={o.value}>{lang === 'en' ? o.labelEn : o.labelSw}</option>)}
              </select>
            </label>
            {regForm.referralSource === 'Mengineyo (andika)' && (
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Specify Other Referral *' : 'Taja Njia Nyingine *'}</span>
                <input required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.otherReferralDetails} onChange={(e) => setRegForm({ ...regForm, otherReferralDetails: e.target.value })} />
              </label>
            )}
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Reception Staff Member' : 'Afisa Mapokezi'}</span>
              <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.receptionStaffName} onChange={(e) => setRegForm({ ...regForm, receptionStaffName: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>{lang === 'en' ? 'Assigned Attendant' : 'Mhudumu Aliyepewa'}</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm bg-white text-[#1B241F]" value={regForm.assignedAttendantId} onChange={(e) => setRegForm({ ...regForm, assignedAttendantId: e.target.value })}>
                <option value="">{lang === 'en' ? '— Unassigned —' : '— Hajapangiwa —'}</option>
                {activeAttendants.map((a) => <option key={a.id} value={a.id}>{a.positionNumber}. {a.fullName}</option>)}
              </select>
            </label>
          </div>

          <label className="text-xs text-[#54635B] space-y-1 block">
            <span>{lang === 'en' ? 'Problem or Reason for Visiting' : 'Tatizo au Sababu ya Kuja'}</span>
            <textarea rows={3} className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm text-[#1B241F]" value={regForm.problemReason} onChange={(e) => setRegForm({ ...regForm, problemReason: e.target.value })} />
          </label>

          {/* Spouse Fields */}
          <div className="pt-4 border-t border-[#E1E5DF] space-y-3">
            <h3 className="font-serif text-xl font-semibold text-[#1B241F]">
              {lang === 'en' ? 'Spouse Information (if applicable)' : 'Taarifa za Mwenza (kama zipo)'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <input placeholder={lang === 'en' ? "Spouse's name" : 'Jina la mwenza'} className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.spouseName} onChange={(e) => setRegForm({ ...regForm, spouseName: e.target.value })} />
              <input type="number" placeholder={lang === 'en' ? "Spouse's age" : 'Umri wa mwenza'} className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.spouseAge} onChange={(e) => setRegForm({ ...regForm, spouseAge: e.target.value })} />
              <input placeholder={lang === 'en' ? "Spouse's phone" : 'Simu ya mwenza'} className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.spousePhone} onChange={(e) => setRegForm({ ...regForm, spousePhone: e.target.value })} />
            </div>
            <input placeholder={lang === 'en' ? "Spouse's reason for visiting" : 'Tatizo au sababu ya mwenza'} className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.spouseProblemReason} onChange={(e) => setRegForm({ ...regForm, spouseProblemReason: e.target.value })} />
          </div>

          {/* Next of Kin 1 & 2 */}
          <div className="pt-4 border-t border-[#E1E5DF] space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[#1B241F]">
              {lang === 'en' ? 'Next of Kin (2 Contacts)' : 'Ndugu wa Karibu (Wawili)'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <input placeholder="1. Full name" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok1Name} onChange={(e) => setRegForm({ ...regForm, nok1Name: e.target.value })} />
              <input placeholder="Relationship" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok1Relationship} onChange={(e) => setRegForm({ ...regForm, nok1Relationship: e.target.value })} />
              <input placeholder="Phone" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok1Phone} onChange={(e) => setRegForm({ ...regForm, nok1Phone: e.target.value })} />
              <input placeholder="Address" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok1Address} onChange={(e) => setRegForm({ ...regForm, nok1Address: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <input placeholder="2. Full name" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok2Name} onChange={(e) => setRegForm({ ...regForm, nok2Name: e.target.value })} />
              <input placeholder="Relationship" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok2Relationship} onChange={(e) => setRegForm({ ...regForm, nok2Relationship: e.target.value })} />
              <input placeholder="Phone" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok2Phone} onChange={(e) => setRegForm({ ...regForm, nok2Phone: e.target.value })} />
              <input placeholder="Address" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={regForm.nok2Address} onChange={(e) => setRegForm({ ...regForm, nok2Address: e.target.value })} />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button type="submit" disabled={submitting} className="min-h-[44px] px-6 rounded-lg bg-[#245440] text-white text-sm font-medium hover:bg-[#1A3E2F] disabled:opacity-60">
              {submitting ? '...' : lang === 'en' ? 'Save Patient Record' : 'Hifadhi Mgonjwa'}
            </button>
            <button type="button" onClick={() => setSubTab('list')} className="min-h-[44px] px-5 rounded-lg border border-[#CBD3C8] text-sm">
              {lang === 'en' ? 'Cancel' : 'Ghairi'}
            </button>
          </div>
        </form>
      )}

      {/* Next of Kin Directory */}
      {subTab === 'nok' && canViewNok && (
        <div className="space-y-4">
          {editingNok && (
            <form onSubmit={handleSaveNok} className="rounded-xl border border-[#245440]/40 bg-white p-5 space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-serif text-xl font-semibold">{editingNok.fileNumber} — {editingNok.patientName}</h3>
                <button type="button" onClick={() => setEditingNok(null)} className="text-xs text-[#54635B]">Close</button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input placeholder="NOK 1 Name" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok1Name ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok1Name: e.target.value })} />
                <input placeholder="Relationship" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok1Relationship ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok1Relationship: e.target.value })} />
                <input placeholder="Phone" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok1Phone ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok1Phone: e.target.value })} />
                <input placeholder="Address" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok1Address ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok1Address: e.target.value })} />
                <input placeholder="NOK 2 Name" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok2Name ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok2Name: e.target.value })} />
                <input placeholder="Relationship" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok2Relationship ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok2Relationship: e.target.value })} />
                <input placeholder="Phone" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok2Phone ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok2Phone: e.target.value })} />
                <input placeholder="Address" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={editingNok.nok2Address ?? ''} onChange={(e) => setEditingNok({ ...editingNok, nok2Address: e.target.value })} />
              </div>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#245440] text-white text-sm font-medium">Save Next of Kin</button>
            </form>
          )}

          {nokList.length === 0 ? (
            <EmptyState
              title={lang === 'en' ? 'No Next of Kin records yet' : 'Hakuna ndugu wa karibu bado'}
              description={lang === 'en' ? 'Register patients first to attach two Next of Kin contacts per patient.' : 'Sajili wagonjwa kwanza ili kuongeza ndugu wawili wa karibu.'}
            />
          ) : (
            <div className="rounded-xl border border-[#E1E5DF] bg-white overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F7F8F6] text-xs text-[#54635B] border-b border-[#E1E5DF]">
                  <tr>
                    <th className="py-3 px-4 text-left">File</th>
                    <th className="py-3 px-4 text-left">Patient</th>
                    <th className="py-3 px-4 text-left">Next of Kin 1</th>
                    <th className="py-3 px-4 text-left">Next of Kin 2</th>
                    {canEditNok && <th className="py-3 px-4 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E5DF]">
                  {nokList.map((n) => (
                    <tr key={n.patientId}>
                      <td className="py-3 px-4 font-mono text-xs text-[#245440]">{n.fileNumber}</td>
                      <td className="py-3 px-4 font-medium">{n.patientName}</td>
                      <td className="py-3 px-4 text-xs text-[#54635B]">{n.nok1Name ? `${n.nok1Name} (${n.nok1Relationship}) · ${n.nok1Phone}` : '—'}</td>
                      <td className="py-3 px-4 text-xs text-[#54635B]">{n.nok2Name ? `${n.nok2Name} (${n.nok2Relationship}) · ${n.nok2Phone}` : '—'}</td>
                      {canEditNok && (
                        <td className="py-3 px-4 text-right">
                          <button onClick={() => setEditingNok(n)} className="text-xs font-medium text-[#245440] hover:underline">Edit</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Formal Edit Approval Requests */}
      {subTab === 'edits' && canViewEdits && (
        <div className="space-y-4">
          {editRequests.length === 0 ? (
            <EmptyState
              title={lang === 'en' ? 'No pending edit requests' : 'Hakuna maombi ya marekebisho'}
              description={lang === 'en' ? 'When non-admin staff propose changes to formal patient details, requests appear here for review before altering the original record.' : 'Maombi ya kubadilisha taarifa rasmi za wagonjwa yataonekana hapa kwa ajili ya kibali.'}
            />
          ) : (
            <div className="space-y-3">
              {editRequests.map((r) => (
                <div key={r.id} className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-[#245440] mr-2">{r.fileNumber}</span>
                      <span className="font-medium text-sm">{r.patientName}</span>
                    </div>
                    <StatusText status={r.status} />
                  </div>
                  <p className="text-xs text-[#54635B]">{r.reason}</p>
                  <div className="grid sm:grid-cols-2 gap-3 text-xs bg-[#F7F8F6] p-3 rounded-lg">
                    <div><strong className="block mb-1">Previous:</strong><pre className="whitespace-pre-wrap font-mono text-[11px]">{JSON.stringify(r.previousValues, null, 2)}</pre></div>
                    <div><strong className="block mb-1">Proposed:</strong><pre className="whitespace-pre-wrap font-mono text-[11px]">{JSON.stringify(r.proposedValues, null, 2)}</pre></div>
                  </div>
                  {r.status === 'pending' && staff.roleCode === 'administrator' && (
                    <div className="flex gap-2">
                      <button onClick={() => decideEditRequest(r.id, 'approved')} className="px-4 py-1.5 rounded-lg bg-[#245440] text-white text-xs font-medium">Approve</button>
                      <button onClick={() => decideEditRequest(r.id, 'rejected')} className="px-4 py-1.5 rounded-lg border border-[#A62E2E]/40 text-[#A62E2E] text-xs font-medium">Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
