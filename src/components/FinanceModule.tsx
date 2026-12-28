import React, { useCallback, useEffect, useState } from 'react';
import { authFetch } from '../lib/firebase.ts';
import type { Lang } from '../shared/constants.ts';
import type { StaffUser } from './DashboardView.tsx';
import type { ReferenceData } from './PatientsModule.tsx';
import { EmptyState, formatTSh, StatusText } from './PortalUI.tsx';

export function FinanceModule({
  staff,
  lang,
  refs,
  mode,
  onToast,
}: {
  staff: StaffUser;
  lang: Lang;
  refs: ReferenceData;
  mode: 'payments' | 'cash_handovers' | 'expenses';
  onToast: (msg: string, type: 'success' | 'error') => void;
}) {
  const [patientsMin, setPatientsMin] = useState<Array<{ id: number; fileNumber: string; fullName: string }>>([]);

  // Payments state
  const [payments, setPayments] = useState<any[]>([]);
  const [payTotals, setPayTotals] = useState({ totalRequired: 0, totalReceived: 0, totalOutstanding: 0 });
  const [payForm, setPayForm] = useState({
    patientId: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    serviceProvided: '',
    daysOrSessions: '1',
    amountRequired: '',
    amountReceived: '',
    paymentMethod: 'Taslimu',
    receiptNumber: '',
    receptionStaffName: staff.fullName,
  });
  const [adjusting, setAdjusting] = useState<any | null>(null);
  const [adjForm, setAdjForm] = useState({ amountReceived: '', receiptNumber: '', paymentMethod: 'Taslimu', reason: '' });

  // Cash handover state
  const [handovers, setHandovers] = useState<any[]>([]);
  const [handForm, setHandForm] = useState({
    handoverDate: new Date().toISOString().slice(0, 10),
    receiptNumber: '',
    amountHandedOver: '',
    receptionStaffName: staff.fullName,
    notes: '',
  });
  const [reconciling, setReconciling] = useState<any | null>(null);
  const [recCounted, setRecCounted] = useState('');
  const [recReason, setRecReason] = useState('');

  // Expenses state
  const [expenses, setExpenses] = useState<any[]>([]);
  const [expApprovals, setExpApprovals] = useState<any[]>([]);
  const [expForm, setExpForm] = useState({
    expenseDate: new Date().toISOString().slice(0, 10),
    category: 'Bajeti ya Chakula',
    description: '',
    amount: '',
    evidenceNumber: '',
  });
  const [rejectingExp, setRejectingExp] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadPatientsMin = useCallback(async () => {
    const res = await authFetch('/api/patients/minimal');
    if (res.ok) {
      const json = await res.json();
      setPatientsMin(json.patients ?? []);
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      if (mode === 'payments') {
        const res = await authFetch('/api/payments');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setPayments(json.payments);
        setPayTotals(json.totals);
        await loadPatientsMin();
      } else if (mode === 'cash_handovers') {
        const res = await authFetch('/api/cash-handovers');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setHandovers(json.handovers);
      } else if (mode === 'expenses') {
        const res = await authFetch('/api/expenses');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setExpenses(json.expenses);
        setExpApprovals(json.approvals);
      }
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }, [mode, loadPatientsMin, onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const paymentMethods = refs.dropdowns['payment_method'] ?? [];
  const expenseCategories = refs.dropdowns['expense_category'] ?? [];

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          patientId: Number(payForm.patientId),
          paymentDate: payForm.paymentDate,
          serviceProvided: payForm.serviceProvided,
          daysOrSessions: Number(payForm.daysOrSessions) || 1,
          amountRequired: Number(payForm.amountRequired) || 0,
          amountReceived: Number(payForm.amountReceived) || 0,
          paymentMethod: payForm.paymentMethod,
          receiptNumber: payForm.receiptNumber,
          receptionStaffName: payForm.receptionStaffName,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Payment recorded & receipt issued.' : 'Malipo na risiti vimehifadhiwa.', 'success');
      setPayForm({ ...payForm, amountRequired: '', amountReceived: '', receiptNumber: '', serviceProvided: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function submitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjusting) return;
    try {
      const res = await authFetch(`/api/payments/${adjusting.id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({
          amountReceived: Number(adjForm.amountReceived) || 0,
          receiptNumber: adjForm.receiptNumber,
          paymentMethod: adjForm.paymentMethod,
          reason: adjForm.reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Auditable payment adjustment recorded.' : 'Marekebisho ya malipo yamehifadhiwa.', 'success');
      setAdjusting(null);
      setAdjForm({ amountReceived: '', receiptNumber: '', paymentMethod: 'Taslimu', reason: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function submitHandover(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/cash-handovers', {
        method: 'POST',
        body: JSON.stringify({
          ...handForm,
          amountHandedOver: Number(handForm.amountHandedOver) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Cash handover logged for accountant verification.' : 'Makabidhiano ya fedha yamehifadhiwa.', 'success');
      setHandForm({ ...handForm, receiptNumber: '', amountHandedOver: '', notes: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function submitReconcile(e: React.FormEvent) {
    e.preventDefault();
    if (!reconciling) return;
    try {
      const res = await authFetch(`/api/cash-handovers/${reconciling.id}/reconcile`, {
        method: 'POST',
        body: JSON.stringify({ amountCounted: Number(recCounted), reason: recReason }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Cash handover reconciled.' : 'Fedha zimehakikiwa.', 'success');
      setReconciling(null);
      setRecCounted('');
      setRecReason('');
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function submitExpense(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await authFetch('/api/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...expForm, amount: Number(expForm.amount) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(lang === 'en' ? 'Expense request submitted for review.' : 'Ombi la matumizi limetumwa kwa idhini.', 'success');
      setExpForm({ ...expForm, description: '', amount: '', evidenceNumber: '' });
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  async function decideExpense(id: number, decision: 'Imeidhinishwa' | 'Imekataliwa', reason = '') {
    try {
      const res = await authFetch(`/api/expenses/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, reason }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      onToast(`${decision}`, 'success');
      setRejectingExp(null);
      setRejectReason('');
      loadData();
    } catch (e: any) {
      onToast(e.message, 'error');
    }
  }

  // ── PAYMENTS VIEW ─────────────────────────────────────────────────────────
  if (mode === 'payments') {
    const canCreate = staff.permissions.includes('payments:create');
    const previewBal = Math.max(0, (Number(payForm.amountRequired) || 0) - (Number(payForm.amountReceived) || 0));

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Amount Required' : 'Jumla Inayotakiwa'}</div>
            <div className="font-mono text-xl font-medium tabular-nums mt-1">{formatTSh(payTotals.totalRequired)}</div>
          </div>
          <div className="rounded-xl border border-[#E1E5DF] bg-white p-5">
            <div className="text-xs text-[#54635B]">{lang === 'en' ? 'Amount Received' : 'Jumla Iliyopokelewa'}</div>
            <div className="font-mono text-xl font-medium tabular-nums text-[#1E6B47] mt-1">{formatTSh(payTotals.totalReceived)}</div>
          </div>
          <div className="rounded-xl border border-[#9A7B3E]/40 bg-[#F9F3E6]/60 p-5">
            <div className="text-xs text-[#7A5E29] font-medium">{lang === 'en' ? 'Outstanding Balance' : 'Salio / Madeni'}</div>
            <div className="font-mono text-xl font-medium tabular-nums mt-1">{formatTSh(payTotals.totalOutstanding)}</div>
          </div>
        </div>

        {canCreate && (
          <form onSubmit={submitPayment} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
              {lang === 'en' ? 'Record Payment (Malipo)' : 'Rekodi Malipo'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Patient *' : 'Mgonjwa *'}</span>
                <select required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm text-[#1B241F]" value={payForm.patientId} onChange={(e) => setPayForm({ ...payForm, patientId: e.target.value })}>
                  <option value="">{lang === 'en' ? 'Select patient...' : 'Chagua mgonjwa...'}</option>
                  {patientsMin.map((p) => <option key={p.id} value={p.id}>{p.fileNumber} — {p.fullName}</option>)}
                </select>
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Date Received *' : 'Tarehe *'}</span>
                <input type="date" required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={payForm.paymentDate} onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Service Provided (Huduma) *' : 'Huduma iliyotolewa *'}</span>
                {refs.services.length > 0 ? (
                  <select required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={payForm.serviceProvided} onChange={(e) => {
                    const svc = refs.services.find((s) => s.name === e.target.value);
                    setPayForm({ ...payForm, serviceProvided: e.target.value, amountRequired: svc && Number(svc.defaultAmount) > 0 ? String(Number(svc.defaultAmount)) : payForm.amountRequired });
                  }}>
                    <option value="">{lang === 'en' ? 'Select configured service...' : 'Chagua huduma...'}</option>
                    {refs.services.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                ) : (
                  <input required placeholder={lang === 'en' ? 'Configure options in Settings' : 'Andika huduma (au sanidi)'} className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={payForm.serviceProvided} onChange={(e) => setPayForm({ ...payForm, serviceProvided: e.target.value })} />
                )}
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Days / Sessions' : 'Idadi ya Siku/Vipindi'}</span>
                <input type="number" min={1} className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={payForm.daysOrSessions} onChange={(e) => setPayForm({ ...payForm, daysOrSessions: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Amount Required (TSh) *' : 'Kiasi Kinachotakiwa (TSh) *'}</span>
                <input type="number" min={0} required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={payForm.amountRequired} onChange={(e) => setPayForm({ ...payForm, amountRequired: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Amount Received (TSh) *' : 'Kiasi Kilichopokelewa (TSh) *'}</span>
                <input type="number" min={0} required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={payForm.amountReceived} onChange={(e) => setPayForm({ ...payForm, amountReceived: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Payment Method *' : 'Njia ya Malipo *'}</span>
                <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}>
                  {paymentMethods.map((m) => <option key={m.value} value={m.value}>{m.value}</option>)}
                </select>
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>{lang === 'en' ? 'Receipt Number *' : 'Namba ya Risiti *'}</span>
                <input required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={payForm.receiptNumber} onChange={(e) => setPayForm({ ...payForm, receiptNumber: e.target.value })} />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#E1E5DF]">
              <div className="text-sm text-[#54635B]">
                {lang === 'en' ? 'Calculated Outstanding Balance:' : 'Salio Linalobaki:'}{' '}
                <strong className="font-mono text-[#1B241F] tabular-nums">{formatTSh(previewBal)}</strong>
              </div>
              <button type="submit" className="min-h-[42px] px-5 rounded-lg bg-[#245440] text-white text-sm font-medium hover:bg-[#1A3E2F]">
                {lang === 'en' ? 'Save Payment' : 'Hifadhi Malipo'}
              </button>
            </div>
          </form>
        )}

        {adjusting && (
          <form onSubmit={submitAdjustment} className="rounded-xl border border-[#245440]/40 bg-[#EBF3EE]/40 p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-serif text-xl font-semibold">Balance Settlement — {adjusting.fileNumber} ({formatTSh(adjusting.outstandingBalance)} remaining)</h3>
              <button type="button" onClick={() => setAdjusting(null)} className="text-xs text-[#54635B]">Cancel</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input type="number" min={0} max={adjusting.outstandingBalance} required placeholder="Amount (TSh)" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] bg-white font-mono text-sm" value={adjForm.amountReceived} onChange={(e) => setAdjForm({ ...adjForm, amountReceived: e.target.value })} />
              <input required placeholder="Receipt No." className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] bg-white font-mono text-sm" value={adjForm.receiptNumber} onChange={(e) => setAdjForm({ ...adjForm, receiptNumber: e.target.value })} />
              <select className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={adjForm.paymentMethod} onChange={(e) => setAdjForm({ ...adjForm, paymentMethod: e.target.value })}>
                {paymentMethods.map((m) => <option key={m.value} value={m.value}>{m.value}</option>)}
              </select>
              <input required placeholder="Reason / note" className="min-h-[40px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} />
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#245440] text-white text-xs font-medium">Post Settlement</button>
          </form>
        )}

        {payments.length === 0 ? (
          <EmptyState title={lang === 'en' ? 'No payments recorded' : 'Hakuna malipo bado'} description={lang === 'en' ? 'Completed payments are immutable; balance settlements create auditable adjustment entries.' : 'Malipo yaliyohifadhiwa hayawezi kufutwa kimyakimya.'} />
        ) : (
          <div className="rounded-xl border border-[#E1E5DF] bg-white overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F8F6] text-xs text-[#54635B] border-b border-[#E1E5DF]">
                <tr>
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-4 text-left">File / Patient</th>
                  <th className="py-3 px-4 text-left">Service & Method</th>
                  <th className="py-3 px-4 text-left">Receipt</th>
                  <th className="py-3 px-4 text-right">Required</th>
                  <th className="py-3 px-4 text-right">Received</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  {canCreate && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E5DF]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">{p.paymentDate}</td>
                    <td className="py-3 px-4"><span className="font-mono text-xs text-[#245440] mr-1.5">{p.fileNumber}</span>{p.patientName}</td>
                    <td className="py-3 px-4 text-xs text-[#54635B]">{p.serviceProvided}<br />{p.paymentMethod}</td>
                    <td className="py-3 px-4 font-mono text-xs">{p.receiptNumber}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatTSh(p.amountRequired)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1E6B47]">{formatTSh(p.amountReceived)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#9A6316]">{formatTSh(p.outstandingBalance)}</td>
                    {canCreate && (
                      <td className="py-3 px-4 text-right">
                        {p.outstandingBalance > 0 && (
                          <button onClick={() => setAdjusting(p)} className="text-xs font-medium text-[#245440] hover:underline whitespace-nowrap">Settle</button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // ── CASH HANDOVERS & RECONCILIATION ───────────────────────────────────────
  if (mode === 'cash_handovers') {
    const canCreate = staff.permissions.includes('cash_handovers:create');
    const canApprove = staff.permissions.includes('cash_handovers:approve');

    return (
      <div className="space-y-6">
        {canCreate && (
          <form onSubmit={submitHandover} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
              {lang === 'en' ? 'Record Cash Handover (Mapokezi ya Fedha)' : 'Rekodi Makabidhiano ya Fedha'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Date *</span>
                <input type="date" required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={handForm.handoverDate} onChange={(e) => setHandForm({ ...handForm, handoverDate: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Receipt Number *</span>
                <input required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={handForm.receiptNumber} onChange={(e) => setHandForm({ ...handForm, receiptNumber: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Amount Handed Over (TSh) *</span>
                <input type="number" min={0} required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={handForm.amountHandedOver} onChange={(e) => setHandForm({ ...handForm, amountHandedOver: e.target.value })} />
              </label>
              <label className="text-xs text-[#54635B] space-y-1 block">
                <span>Reception Staff</span>
                <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={handForm.receptionStaffName} onChange={(e) => setHandForm({ ...handForm, receptionStaffName: e.target.value })} />
              </label>
            </div>
            <div className="flex justify-end">
              <button type="submit" className="min-h-[42px] px-5 rounded-lg bg-[#245440] text-white text-sm font-medium">
                {lang === 'en' ? 'Submit Handover' : 'Tuma Makabidhiano'}
              </button>
            </div>
          </form>
        )}

        {reconciling && (
          <form onSubmit={submitReconcile} className="rounded-xl border border-[#245440]/40 bg-[#EBF3EE]/40 p-5 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="font-serif text-xl font-semibold">Reconcile {reconciling.recordNumber} — Handed Over: {formatTSh(reconciling.amountHandedOver)}</h3>
              <button type="button" onClick={() => setReconciling(null)} className="text-xs text-[#54635B]">Cancel</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input type="number" min={0} required placeholder="Amount Counted by Accountant (TSh)" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white font-mono text-sm" value={recCounted} onChange={(e) => setRecCounted(e.target.value)} />
              <input placeholder="Reconciliation note / reason" className="min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={recReason} onChange={(e) => setRecReason(e.target.value)} />
            </div>
            <div className="flex items-center justify-between text-xs text-[#54635B]">
              <span>Calculated Difference: <strong className="font-mono text-[#1B241F]">{formatTSh(Number(reconciling.amountHandedOver) - (Number(recCounted) || 0))}</strong></span>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#245440] text-white font-medium">Save Reconciliation</button>
            </div>
          </form>
        )}

        {handovers.length === 0 ? (
          <EmptyState title={lang === 'en' ? 'No cash handovers yet' : 'Hakuna makabidhiano bado'} description={lang === 'en' ? 'Handovers submitted by Reception are counted and reconciled here by the Accountant.' : 'Fedha zinazokabidhiwa na Mapokezi zinahesabiwa na kuhakikiwa hapa na Mhasibu.'} />
        ) : (
          <div className="rounded-xl border border-[#E1E5DF] bg-white overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F7F8F6] text-xs text-[#54635B] border-b border-[#E1E5DF]">
                <tr>
                  <th className="py-3 px-4 text-left">Record</th>
                  <th className="py-3 px-4 text-left">Date</th>
                  <th className="py-3 px-4 text-left">Receipt</th>
                  <th className="py-3 px-4 text-right">Handed Over</th>
                  <th className="py-3 px-4 text-right">Counted</th>
                  <th className="py-3 px-4 text-right">Difference</th>
                  <th className="py-3 px-4 text-left">Status</th>
                  {canApprove && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E5DF]">
                {handovers.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4 font-mono text-xs text-[#245440]">{h.recordNumber}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{h.handoverDate}</td>
                    <td className="py-3 px-4 font-mono text-xs">{h.receiptNumber}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatTSh(h.amountHandedOver)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{h.amountCounted !== null ? formatTSh(h.amountCounted) : '—'}</td>
                    <td className={`py-3 px-4 text-right font-mono tabular-nums ${h.difference ? 'text-[#A62E2E] font-medium' : ''}`}>{h.difference !== null ? formatTSh(h.difference) : '—'}</td>
                    <td className="py-3 px-4"><StatusText status={h.status} /></td>
                    {canApprove && (
                      <td className="py-3 px-4 text-right">
                        {!(h.receptionUserId === staff.id && staff.roleCode !== 'administrator') && (
                          <button onClick={() => { setReconciling(h); setRecCounted(h.amountCounted ?? ''); }} className="text-xs font-medium text-[#245440] hover:underline">
                            {h.amountCounted === null ? 'Reconcile' : 'Recount'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // ── EXPENSES & SEPARATION-OF-DUTIES APPROVALS ─────────────────────────────
  const canCreateExp = staff.permissions.includes('expenses:create') && staff.roleCode !== 'coordinator';
  const canApproveExp = staff.permissions.includes('expenses:approve');
  const canRejectExp = staff.permissions.includes('expenses:reject');

  return (
    <div className="space-y-6">
      {canCreateExp && (
        <form onSubmit={submitExpense} className="rounded-xl border border-[#E1E5DF] bg-white p-6 space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#1B241F]">
            {lang === 'en' ? 'Submit Expense Request (Matumizi)' : 'Tuma Ombi la Matumizi'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Date *</span>
              <input type="date" required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={expForm.expenseDate} onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Category *</span>
              <select className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] bg-white text-sm" value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
                {expenseCategories.map((c) => <option key={c.value} value={c.value}>{c.value}</option>)}
              </select>
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Amount (TSh) *</span>
              <input type="number" min={1} required className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
            </label>
            <label className="text-xs text-[#54635B] space-y-1 block">
              <span>Receipt / Evidence No.</span>
              <input className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] font-mono text-sm" value={expForm.evidenceNumber} onChange={(e) => setExpForm({ ...expForm, evidenceNumber: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input required placeholder={lang === 'en' ? 'Expense description...' : 'Maelezo ya matumizi...'} className="flex-1 min-h-[42px] px-3 rounded-lg border border-[#CBD3C8] text-sm" value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} />
            <button type="submit" className="min-h-[42px] px-5 rounded-lg bg-[#245440] text-white text-sm font-medium whitespace-nowrap">
              {lang === 'en' ? 'Submit Request' : 'Tuma Ombi'}
            </button>
          </div>
        </form>
      )}

      {rejectingExp && (
        <div className="rounded-xl border border-[#A62E2E]/40 bg-[#FBECEC]/60 p-5 space-y-3">
          <div className="text-sm font-medium text-[#A62E2E]">Reject {rejectingExp.recordNumber} ({formatTSh(rejectingExp.amount)}) — reason required</div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="State reason for rejection..." className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#A62E2E]/40 bg-white text-sm" />
            <button onClick={() => decideExpense(rejectingExp.id, 'Imekataliwa', rejectReason)} className="px-4 py-2 rounded-lg bg-[#A62E2E] text-white text-xs font-medium">Confirm Rejection</button>
            <button onClick={() => { setRejectingExp(null); setRejectReason(''); }} className="px-4 py-2 rounded-lg border border-[#CBD3C8] bg-white text-xs">Cancel</button>
          </div>
        </div>
      )}

      {expenses.length === 0 ? (
        <EmptyState title={lang === 'en' ? 'No expense requests yet' : 'Hakuna maombi ya matumizi bado'} description={lang === 'en' ? 'Requesters cannot approve their own expenses. All approvals and rejections are permanently audited.' : 'Mwombaji hawezi kuidhinisha ombi lake mwenyewe.'} />
      ) : (
        <div className="rounded-xl border border-[#E1E5DF] bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F8F6] text-xs text-[#54635B] border-b border-[#E1E5DF]">
              <tr>
                <th className="py-3 px-4 text-left">Record</th>
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-4 text-left">Category & Description</th>
                <th className="py-3 px-4 text-left">Requester</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-left">Status</th>
                {(canApproveExp || canRejectExp) && <th className="py-3 px-4 text-right">Decision</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E5DF]">
              {expenses.map((ex) => {
                const isOwn = ex.requesterUserId === staff.id;
                return (
                  <tr key={ex.id}>
                    <td className="py-3 px-4 font-mono text-xs text-[#245440]">{ex.recordNumber}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums">{ex.expenseDate}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#1B241F]">{ex.category}</div>
                      <div className="text-xs text-[#54635B]">{ex.description}</div>
                      {ex.rejectionReason && <div className="text-xs text-[#A62E2E] mt-0.5">Reason: {ex.rejectionReason}</div>}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#54635B]">{ex.requestingStaffName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatTSh(ex.amount)}</td>
                    <td className="py-3 px-4"><StatusText status={ex.approvalStatus} /></td>
                    {(canApproveExp || canRejectExp) && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {ex.approvalStatus === 'Inasubiri' ? (
                          isOwn ? (
                            <span className="text-[11px] text-[#75837B] italic">Own request</span>
                          ) : (
                            <div className="inline-flex gap-2">
                              {canApproveExp && <button onClick={() => decideExpense(ex.id, 'Imeidhinishwa')} className="text-xs font-medium text-[#1E6B47] hover:underline">Approve</button>}
                              {canRejectExp && <button onClick={() => setRejectingExp(ex)} className="text-xs font-medium text-[#A62E2E] hover:underline">Reject</button>}
                            </div>
                          )
                        ) : (
                          <span className="text-[11px] text-[#75837B]">{ex.coordinatorName}</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {expApprovals.length > 0 && (
        <div className="rounded-xl border border-[#E1E5DF] bg-white p-5 space-y-3">
          <h3 className="font-serif text-xl font-semibold text-[#1B241F]">Approval Decision History</h3>
          <div className="divide-y divide-[#E1E5DF] text-xs">
            {expApprovals.slice(0, 12).map((a) => (
              <div key={a.id} className="py-2 flex flex-wrap justify-between gap-2">
                <span><strong>{a.decidedByName}</strong> · <StatusText status={a.decision} /> · {formatTSh(a.amountAtDecision)}</span>
                <span className="text-[#75837B]">{a.reason || '—'} · {new Date(a.decidedAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
