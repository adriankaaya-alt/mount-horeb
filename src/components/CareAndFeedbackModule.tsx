import React, { useCallback, useEffect, useState } from 'react';
import { Calendar as CalendarIcon, List } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { Lang } from '../shared/constants.ts';
import { tr } from '../lib/i18n.ts';
import type { StaffUser } from './DashboardView.tsx';
import type { ReferenceData } from './PatientsModule.tsx';
import { EmptyState, RatingDisplay, RatingSelector, StatusText } from './PortalUI.tsx';

export function CareAndFeedbackModule({
  staff,
  lang,
  refs,
  mode,
  onToast,
}: {
  staff: StaffUser;
  lang: Lang;
  refs: ReferenceData;
  mode: 'patient_feedback' | 'collector_feedback' | 'appointments' | 'spiritual_care';
  onToast: (msg: string, type: 'success' | 'error') => void;
}) {
  const t = tr(lang);
  const [patientsMin, setPatientsMin] = useState<Array<{ id: number; fileNumber: string; fullName: string }>>([]);
  const [pfList, setPfList] = useState<any[]>([]);
  const [cfList, setCfList] = useState<any[]>([]);
  const [appts, setAppts] = useState<any[]>([]);
  const [projs, setProjs] = useState<any[]>([]);
  const [scList, setScList] = useState<any[]>([]);
  const [apptView, setApptView] = useState<'list' | 'calendar'>('list');

  const [pfForm, setPfForm] = useState({
    departureDate: new Date().toISOString().slice(0, 10),
    patientId: '',
    attendantId: '',
    receptionHospitality: 4,
    medicalOrPrayerService: 4,
    attendantService: 4,
    cleanlinessEnvironment: 4,
    accommodationFood: 4,
    paymentReceiptTransparency: 4,
    currentHealthCondition: '',
    wouldRecommend: 'Ndiyo',
    requiresFollowUp: 'Hapana',
    comments: '',
  });

  // Note: Strictly NO "muda wa kusubiri" / waiting time field!
  const [cfForm, setCfForm] = useState({
    feedbackDate: new Date().toISOString().slice(0, 10),
    patientId: '',
    collectorName: '',
    relationship: '',
    phone: '',
    receptionHospitality: 4,
    communicationCondition: 4,
    cleanlinessEnvironment: 4,
    paymentReceiptTransparency: 4,
    patientConditionAtCollection: '',
    wouldRecommend: 'Ndiyo',
    needsCoordinatorContact: 'Hapana',
    comments: '',
  });

  const [apptForm, setApptForm] = useState({
    title: '',
    patientId: '',
    appointmentDate: new Date().toISOString().slice(0, 10),
    appointmentTime: '09:00',
    assignedStaffName: staff.fullName,
    description: '',
    notes: '',
  });

  const [projForm, setProjForm] = useState({
    title: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    description: '',
  });

  const [scForm, setScForm] = useState({
    patientId: '',
    attendantId: '',
    careDate: new Date().toISOString().slice(0, 10),
    activity: '',
    notes: '',
    requiresFollowUp: 'Hapana',
    followUpDate: '',
    status: 'ongoing',
  });

  const loadData = useCallback(async () => {
    try {
      const pRes = await authFetch('/api/patients/minimal');
      if (pRes.ok) {
        const pj = await pRes.json();
        setPatientsMin(pj.patients ?? []);
      }

      if (mode === 'patient_feedback') {
        const res = await authFetch('/api/patient-feedback');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setPfList(json.feedback);
      } else if (mode === 'collector_feedback') {
        const res = await authFetch('/api/collector-feedback');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setCfList(json.feedback);
      } else if (mode === 'appointments') {
        const res = await authFetch('/api/appointments');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setAppts(json.appointments);
        setProjs(json.projects);
      } else if (mode === 'spiritual_care') {
        const res = await authFetch('/api/spiritual-care');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setScList(json.records);
      }
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }, [mode, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeAttendants = refs.attendants.filter((a) => a.fullName && a.isActive);

  async function submitPf(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/patient-feedback', {
        method: 'POST',
        body: JSON.stringify({
          ...pfForm,
          patientId: Number(pfForm.patientId),
          attendantId: pfForm.attendantId ? Number(pfForm.attendantId) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Patient feedback saved.' : 'Maoni ya mgonjwa yamehifadhiwa.', 'success');
      setPfForm({ ...pfForm, patientId: '', currentHealthCondition: '', comments: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function submitCf(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/collector-feedback', {
        method: 'POST',
        body: JSON.stringify({ ...cfForm, patientId: Number(cfForm.patientId) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Collector feedback saved.' : 'Maoni ya aliyemchukua yamehifadhiwa.', 'success');
      setCfForm({ ...cfForm, patientId: '', collectorName: '', relationship: '', phone: '', patientConditionAtCollection: '', comments: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function submitAppt(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({ ...apptForm, patientId: apptForm.patientId ? Number(apptForm.patientId) : null }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Appointment scheduled.' : 'Miadi imepangwa.', 'success');
      setApptForm({ ...apptForm, title: '', patientId: '', description: '', notes: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function submitProject(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify(projForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Project added.' : 'Mradi umeongezwa.', 'success');
      setProjForm({ title: '', startDate: new Date().toISOString().slice(0, 10), endDate: '', description: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function updateApptStatus(id: number, status: string) {
    const res = await authFetch(`/api/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      loadData();
      onToast('Updated.', 'success');
    }
  }

  async function submitSc(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/spiritual-care', {
        method: 'POST',
        body: JSON.stringify({
          ...scForm,
          patientId: Number(scForm.patientId),
          attendantId: scForm.attendantId ? Number(scForm.attendantId) : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Spiritual care record saved.' : 'Kumbukumbu ya huduma ya kiroho imehifadhiwa.', 'success');
      setScForm({ ...scForm, patientId: '', activity: '', notes: '', followUpDate: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  // ── PATIENT FEEDBACK ──────────────────────────────────────────────────────
  if (mode === 'patient_feedback') {
    const canCreate = staff.permissions.includes('patient_feedback:create');
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[#E1E5DF] bg-[#F1F4F0] px-5 py-3 text-xs text-[#54635B]">
          {t.ratingLegend}
        </div>

        {canCreate && (
          <form onSubmit={submitPf} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
              {lang === 'en' ? 'Patient Feedback (Maoni ya Mgonjwa)' : 'Maoni ya Mgonjwa'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Departure Date *</span>
                <input type="date" required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={pfForm.departureDate} onChange={(e) => setPfForm({ ...pfForm, departureDate: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Patient *</span>
                <select required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={pfForm.patientId} onChange={(e) => setPfForm({ ...pfForm, patientId: e.target.value })}>
                  <option value="">Select patient...</option>
                  {patientsMin.map((p) => <option key={p.id} value={p.id}>{p.fileNumber} — {p.fullName}</option>)}
                </select>
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Attendant Who Served</span>
                <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={pfForm.attendantId} onChange={(e) => setPfForm({ ...pfForm, attendantId: e.target.value })}>
                  <option value="">Select attendant...</option>
                  {activeAttendants.map((a) => <option key={a.id} value={a.id}>{a.positionNumber}. {a.fullName}</option>)}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-[#E1E5DF]">
              <RatingSelector lang={lang} label={lang === 'en' ? 'Reception hospitality' : 'Ukarimu wa mapokezi'} value={pfForm.receptionHospitality} onChange={(v) => setPfForm({ ...pfForm, receptionHospitality: v })} />
              <RatingSelector lang={lang} label={lang === 'en' ? 'Medical or prayer service' : 'Huduma ya matibabu / maombi'} value={pfForm.medicalOrPrayerService} onChange={(v) => setPfForm({ ...pfForm, medicalOrPrayerService: v })} />
              <RatingSelector lang={lang} label={lang === 'en' ? 'Attendant service' : 'Huduma ya mhudumu'} value={pfForm.attendantService} onChange={(v) => setPfForm({ ...pfForm, attendantService: v })} />
              <RatingSelector lang={lang} label={lang === 'en' ? 'Cleanliness and environment' : 'Usafi na mazingira'} value={pfForm.cleanlinessEnvironment} onChange={(v) => setPfForm({ ...pfForm, cleanlinessEnvironment: v })} />
              <RatingSelector lang={lang} label={lang === 'en' ? 'Accommodation and food' : 'Malazi na chakula'} value={pfForm.accommodationFood} onChange={(v) => setPfForm({ ...pfForm, accommodationFood: v })} />
              <RatingSelector lang={lang} label={lang === 'en' ? 'Payment and receipt transparency' : 'Uwazi wa malipo na risiti'} value={pfForm.paymentReceiptTransparency} onChange={(v) => setPfForm({ ...pfForm, paymentReceiptTransparency: v })} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Current Health Condition</span>
                <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={pfForm.currentHealthCondition} onChange={(e) => setPfForm({ ...pfForm, currentHealthCondition: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Would Recommend Service?</span>
                <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={pfForm.wouldRecommend} onChange={(e) => setPfForm({ ...pfForm, wouldRecommend: e.target.value })}>
                  <option value="Ndiyo">Ndiyo (Yes)</option>
                  <option value="Hapana">Hapana (No)</option>
                </select>
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Requires Follow-up?</span>
                <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={pfForm.requiresFollowUp} onChange={(e) => setPfForm({ ...pfForm, requiresFollowUp: e.target.value })}>
                  <option value="Hapana">Hapana (No)</option>
                  <option value="Ndiyo">Ndiyo (Yes)</option>
                </select>
              </label>
            </div>
            <textarea rows={2} placeholder="Comments and suggestions..." className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm" value={pfForm.comments} onChange={(e) => setPfForm({ ...pfForm, comments: e.target.value })} />
            <button type="submit" className="min-h-[44px] px-6 rounded-lg bg-[#245440] text-white text-sm font-medium">Save Patient Feedback</button>
          </form>
        )}

        {pfList.length === 0 ? (
          <EmptyState title="No patient feedback recorded yet" description="Feedback entries capture ratings with their full Swahili and English meanings." />
        ) : (
          <div className="space-y-3">
            {pfList.map((f) => (
              <div key={f.id} className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-3">
                <div className="flex flex-wrap justify-between gap-2 border-b border-[#E1E5DF] pb-2">
                  <div>
                    <span className="font-mono text-xs text-[#245440] mr-2">{f.fileNumber}</span>
                    <strong className="text-sm">{f.patientName}</strong>
                    {f.attendantName && <span className="text-xs text-[#54635B] ml-2">· {f.attendantName}</span>}
                  </div>
                  <span className="font-mono text-xs text-[#54635B]">{f.departureDate}</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                  <div>Hospitality: <RatingDisplay value={f.receptionHospitality} lang={lang} /></div>
                  <div>Service: <RatingDisplay value={f.medicalOrPrayerService} lang={lang} /></div>
                  <div>Attendant: <RatingDisplay value={f.attendantService} lang={lang} /></div>
                  <div>Cleanliness: <RatingDisplay value={f.cleanlinessEnvironment} lang={lang} /></div>
                  <div>Food/Stay: <RatingDisplay value={f.accommodationFood} lang={lang} /></div>
                  <div>Transparency: <RatingDisplay value={f.paymentReceiptTransparency} lang={lang} /></div>
                </div>
                {f.comments && <p className="text-sm text-[#54635B] italic">“{f.comments}”</p>}
                <div className="text-xs text-[#75837B]">
                  Recommend: <strong className="text-[#1B241F]">{f.wouldRecommend}</strong> · Follow-up: <strong className="text-[#1B241F]">{f.requiresFollowUp}</strong>
                  {f.currentHealthCondition ? ` · Condition: ${f.currentHealthCondition}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── COLLECTOR / FOLLOW-UP FEEDBACK (NO waiting-time field!) ───────────────
  if (mode === 'collector_feedback') {
    const canCreate = staff.permissions.includes('collector_feedback:create');
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[#E1E5DF] bg-[#F1F4F0] px-5 py-3 text-xs text-[#54635B]">
          {t.ratingLegend}
        </div>

        {canCreate && (
          <form onSubmit={submitCf} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">{t.collectorTitle}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Date *</span>
                <input type="date" required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={cfForm.feedbackDate} onChange={(e) => setCfForm({ ...cfForm, feedbackDate: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Patient *</span>
                <select required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={cfForm.patientId} onChange={(e) => setCfForm({ ...cfForm, patientId: e.target.value })}>
                  <option value="">Select patient...</option>
                  {patientsMin.map((p) => <option key={p.id} value={p.id}>{p.fileNumber} — {p.fullName}</option>)}
                </select>
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Person Who Collected / Followed Up *</span>
                <input required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={cfForm.collectorName} onChange={(e) => setCfForm({ ...cfForm, collectorName: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Relationship</span>
                <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={cfForm.relationship} onChange={(e) => setCfForm({ ...cfForm, relationship: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Phone Number</span>
                <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={cfForm.phone} onChange={(e) => setCfForm({ ...cfForm, phone: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Patient Condition at Collection</span>
                <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={cfForm.patientConditionAtCollection} onChange={(e) => setCfForm({ ...cfForm, patientConditionAtCollection: e.target.value })} />
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-[#E1E5DF]">
              <RatingSelector lang={lang} label="Reception hospitality" value={cfForm.receptionHospitality} onChange={(v) => setCfForm({ ...cfForm, receptionHospitality: v })} />
              <RatingSelector lang={lang} label="Communication about patient's condition" value={cfForm.communicationCondition} onChange={(v) => setCfForm({ ...cfForm, communicationCondition: v })} />
              <RatingSelector lang={lang} label="Cleanliness and environment" value={cfForm.cleanlinessEnvironment} onChange={(v) => setCfForm({ ...cfForm, cleanlinessEnvironment: v })} />
              <RatingSelector lang={lang} label="Payment and receipt transparency" value={cfForm.paymentReceiptTransparency} onChange={(v) => setCfForm({ ...cfForm, paymentReceiptTransparency: v })} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Would Recommend?</span>
                <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={cfForm.wouldRecommend} onChange={(e) => setCfForm({ ...cfForm, wouldRecommend: e.target.value })}>
                  <option value="Ndiyo">Ndiyo (Yes)</option>
                  <option value="Hapana">Hapana (No)</option>
                </select>
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Needs to Contact Coordinator?</span>
                <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={cfForm.needsCoordinatorContact} onChange={(e) => setCfForm({ ...cfForm, needsCoordinatorContact: e.target.value })}>
                  <option value="Hapana">Hapana (No)</option>
                  <option value="Ndiyo">Ndiyo (Yes)</option>
                </select>
              </label>
            </div>
            <textarea rows={2} placeholder="Comments and suggestions..." className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm" value={cfForm.comments} onChange={(e) => setCfForm({ ...cfForm, comments: e.target.value })} />
            <button type="submit" className="min-h-[44px] px-6 rounded-lg bg-[#245440] text-white text-sm font-medium">Save Feedback</button>
          </form>
        )}

        {cfList.length === 0 ? (
          <EmptyState title="No collector feedback yet" description="Records feedback from the person who collected or followed up the patient." />
        ) : (
          <div className="space-y-3">
            {cfList.map((f) => (
              <div key={f.id} className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
                <div className="flex flex-wrap justify-between gap-2 border-b border-[#E1E5DF] pb-2">
                  <div>
                    <strong className="text-sm">{f.collectorName}</strong>
                    <span className="text-xs text-[#54635B] ml-2">({f.relationship || '—'}) · {f.fileNumber} {f.patientName}</span>
                  </div>
                  <span className="font-mono text-xs text-[#54635B]">{f.feedbackDate}</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                  <div>Hospitality: <RatingDisplay value={f.receptionHospitality} lang={lang} /></div>
                  <div>Communication: <RatingDisplay value={f.communicationCondition} lang={lang} /></div>
                  <div>Cleanliness: <RatingDisplay value={f.cleanlinessEnvironment} lang={lang} /></div>
                  <div>Transparency: <RatingDisplay value={f.paymentReceiptTransparency} lang={lang} /></div>
                </div>
                {f.comments && <p className="text-sm text-[#54635B] italic">“{f.comments}”</p>}
                <div className="text-xs text-[#75837B]">
                  Condition at collection: <strong className="text-[#1B241F]">{f.patientConditionAtCollection || '—'}</strong> · Needs Coordinator: <strong className="text-[#1B241F]">{f.needsCoordinatorContact}</strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── APPOINTMENTS & PROJECTS ───────────────────────────────────────────────
  if (mode === 'appointments') {
    const canCreate = staff.permissions.includes('appointments:create');
    const groupedByDate = appts.reduce((acc: Record<string, any[]>, a) => {
      acc[a.appointmentDate] = acc[a.appointmentDate] || [];
      acc[a.appointmentDate].push(a);
      return acc;
    }, {});

    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-serif text-3xl font-semibold text-[#1B241F]">
            {lang === 'en' ? 'Appointments & Projects' : 'Miadi na Miradi'}
          </h2>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9EDE7]">
            <button onClick={() => setApptView('list')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${apptView === 'list' ? 'bg-white text-[#1B241F] shadow-sm' : 'text-[#54635B]'}`}>
              <List className="w-3.5 h-3.5" /> List
            </button>
            <button onClick={() => setApptView('calendar')} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${apptView === 'calendar' ? 'bg-white text-[#1B241F] shadow-sm' : 'text-[#54635B]'}`}>
              <CalendarIcon className="w-3.5 h-3.5" /> Schedule
            </button>
          </div>
        </div>

        {canCreate && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={submitAppt} className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-3">
              <h3 className="font-serif text-xl font-semibold">New Appointment</h3>
              <input required placeholder="Appointment title *" className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={apptForm.title} onChange={(e) => setApptForm({ ...apptForm, title: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <input type="date" required className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={apptForm.appointmentDate} onChange={(e) => setApptForm({ ...apptForm, appointmentDate: e.target.value })} />
                <input type="time" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={apptForm.appointmentTime} onChange={(e) => setApptForm({ ...apptForm, appointmentTime: e.target.value })} />
              </div>
              <select className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={apptForm.patientId} onChange={(e) => setApptForm({ ...apptForm, patientId: e.target.value })}>
                <option value="">Optional patient reference...</option>
                {patientsMin.map((p) => <option key={p.id} value={p.id}>{p.fileNumber} — {p.fullName}</option>)}
              </select>
              <input placeholder="Notes / description" className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={apptForm.description} onChange={(e) => setApptForm({ ...apptForm, description: e.target.value })} />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#245440] text-white text-sm font-medium">Schedule Appointment</button>
            </form>

            <form onSubmit={submitProject} className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-3">
              <h3 className="font-serif text-xl font-semibold">New Ministry Project</h3>
              <input required placeholder="Project title *" className="w-full min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={projForm.title} onChange={(e) => setProjForm({ ...projForm, title: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <input type="date" required className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={projForm.startDate} onChange={(e) => setProjForm({ ...projForm, startDate: e.target.value })} />
                <input type="date" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={projForm.endDate} onChange={(e) => setProjForm({ ...projForm, endDate: e.target.value })} />
              </div>
              <textarea rows={2} placeholder="Project description..." className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm" value={projForm.description} onChange={(e) => setProjForm({ ...projForm, description: e.target.value })} />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#245440] text-white text-sm font-medium">Add Project</button>
            </form>
          </div>
        )}

        {apptView === 'list' ? (
          appts.length === 0 ? (
            <EmptyState title="No appointments scheduled" description="Appointments and ministry projects appear here for authorized staff." />
          ) : (
            <div className="rounded-xl border border-[#E1E5DF] bg-white divide-y divide-[#E1E5DF]">
              {appts.map((a) => (
                <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-medium text-sm text-[#1B241F]">{a.title}</div>
                    <div className="text-xs text-[#54635B]">
                      {a.appointmentDate} · {a.appointmentTime} · {a.assignedStaffName}
                      {a.fileNumber ? ` · ${a.fileNumber}` : ''}
                    </div>
                    {a.description && <p className="text-xs text-[#75837B] mt-1">{a.description}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusText status={a.status} />
                    {a.status === 'scheduled' && staff.permissions.includes('appointments:edit') && (
                      <button onClick={() => updateApptStatus(a.id, 'completed')} className="text-xs text-[#245440] font-medium hover:underline">Complete</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(groupedByDate).map(([date, items]) => (
              <div key={date} className="rounded-xl border border-[#E1E5DF] bg-white p-4 space-y-2">
                <div className="font-mono text-xs font-medium text-[#245440] border-b border-[#E1E5DF] pb-2">{date}</div>
                {(items as any[]).map((a) => (
                  <div key={a.id} className="text-xs space-y-0.5 py-1">
                    <div className="font-medium text-[#1B241F]">{a.appointmentTime} — {a.title}</div>
                    <div className="text-[#54635B]">{a.assignedStaffName}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {projs.length > 0 && (
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-3">
            <h3 className="font-serif text-xl font-semibold">Projects</h3>
            <div className="divide-y divide-[#E1E5DF]">
              {projs.map((pr) => (
                <div key={pr.id} className="py-3 flex justify-between items-center gap-4 text-sm">
                  <div>
                    <div className="font-medium">{pr.title}</div>
                    <div className="text-xs text-[#54635B]">{pr.startDate} {pr.endDate ? `→ ${pr.endDate}` : ''} · {pr.description}</div>
                  </div>
                  <StatusText status={pr.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── SPIRITUAL CARE ────────────────────────────────────────────────────────
  const canCreateSc = staff.permissions.includes('spiritual_care:create');
  return (
    <div className="space-y-6">
      {canCreateSc && (
        <form onSubmit={submitSc} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
            {lang === 'en' ? 'Spiritual Care Record (Huduma ya Kiroho)' : 'Rekodi ya Huduma ya Kiroho'}
          </h2>
          <p className="text-xs text-[#54635B]">
            {lang === 'en'
              ? 'Confidential pastoral notes are restricted to authorized personnel and linked by minimum patient reference.'
              : 'Maelezo ya siri ya kiroho yanapatikana kwa wahudumu walioidhinishwa pekee.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Patient Reference *</span>
              <select required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={scForm.patientId} onChange={(e) => setScForm({ ...scForm, patientId: e.target.value })}>
                <option value="">Select patient...</option>
                {patientsMin.map((p) => <option key={p.id} value={p.id}>{p.fileNumber} — {p.fullName}</option>)}
              </select>
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Assigned Spiritual Attendant</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={scForm.attendantId} onChange={(e) => setScForm({ ...scForm, attendantId: e.target.value })}>
                <option value="">Select attendant...</option>
                {activeAttendants.map((a) => <option key={a.id} value={a.id}>{a.positionNumber}. {a.fullName}</option>)}
              </select>
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Care Date *</span>
              <input type="date" required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={scForm.careDate} onChange={(e) => setScForm({ ...scForm, careDate: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Spiritual Care Activity *</span>
              <input required placeholder="e.g. Prayer session, Counseling" className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={scForm.activity} onChange={(e) => setScForm({ ...scForm, activity: e.target.value })} />
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Follow-up Required?</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={scForm.requiresFollowUp} onChange={(e) => setScForm({ ...scForm, requiresFollowUp: e.target.value })}>
                <option value="Hapana">Hapana (No)</option>
                <option value="Ndiyo">Ndiyo (Yes)</option>
              </select>
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Follow-up Date</span>
              <input type="date" className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={scForm.followUpDate} onChange={(e) => setScForm({ ...scForm, followUpDate: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Status</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={scForm.status} onChange={(e) => setScForm({ ...scForm, status: e.target.value })}>
                <option value="ongoing">Ongoing</option>
                <option value="follow_up_needed">Follow-up Needed</option>
                <option value="completed">Completed</option>
              </select>
            </label>
          </div>
          <textarea rows={2} placeholder="Confidential pastoral care notes..." className="w-full p-3 rounded-lg border border-[#CBD3C8] text-sm" value={scForm.notes} onChange={(e) => setScForm({ ...scForm, notes: e.target.value })} />
          <button type="submit" className="min-h-[44px] px-6 rounded-lg bg-[#245440] text-white text-sm font-medium">Save Spiritual Care Record</button>
        </form>
      )}

      {scList.length === 0 ? (
        <EmptyState title="No spiritual care records yet" description="Prayer sessions, counseling notes, and follow-up schedules will appear here." />
      ) : (
        <div className="space-y-3">
          {scList.map((r) => (
            <div key={r.id} className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-[#245440] mr-2">{r.fileNumber}</span>
                  <strong className="text-sm">{r.patientName}</strong>
                  <span className="text-xs text-[#54635B] ml-2">· {r.activity}</span>
                </div>
                <StatusText status={r.status} />
              </div>
              {r.notes && <p className="text-sm text-[#54635B]">{r.notes}</p>}
              <div className="text-xs text-[#75837B]">
                {r.careDate} · {r.attendantName || '—'} · Follow-up: {r.requiresFollowUp} {r.followUpDate ? `(${r.followUpDate})` : ''}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
