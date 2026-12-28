import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  cashHandovers,
  cashReconciliations,
  expenseApprovals,
  expenses,
  patients,
  payments,
  receipts,
} from '../db/schema.ts';
import {
  logAudit,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  generateNextCashHandoverNumber,
  generateNextExpenseNumber,
  parseNumeric,
  sendError,
  todayISO,
} from './helpers.ts';

export const financeRouter = Router();

// ── Payments & Receipts ─────────────────────────────────────────────────────
financeRouter.get('/payments', requireAuth, requirePermission('payments', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: payments.id,
        patientId: payments.patientId,
        fileNumber: patients.fileNumber,
        patientName: patients.fullName,
        paymentDate: payments.paymentDate,
        serviceProvided: payments.serviceProvided,
        daysOrSessions: payments.daysOrSessions,
        amountRequired: payments.amountRequired,
        amountReceived: payments.amountReceived,
        outstandingBalance: payments.outstandingBalance,
        paymentMethod: payments.paymentMethod,
        receiptNumber: payments.receiptNumber,
        receptionStaffName: payments.receptionStaffName,
        isAdjustment: payments.isAdjustment,
        adjustmentReason: payments.adjustmentReason,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .innerJoin(patients, eq(payments.patientId, patients.id))
      .orderBy(desc(payments.paymentDate), desc(payments.id))
      .limit(500);

    const [totals] = await db
      .select({
        totalRequired: sql<string>`COALESCE(SUM(${payments.amountRequired}), 0)`,
        totalReceived: sql<string>`COALESCE(SUM(${payments.amountReceived}), 0)`,
        totalOutstanding: sql<string>`COALESCE(SUM(${payments.outstandingBalance}), 0)`,
      })
      .from(payments);

    res.json({
      payments: rows.map((r) => ({
        ...r,
        amountRequired: parseNumeric(r.amountRequired),
        amountReceived: parseNumeric(r.amountReceived),
        outstandingBalance: parseNumeric(r.outstandingBalance),
      })),
      totals: {
        totalRequired: parseNumeric(totals?.totalRequired),
        totalReceived: parseNumeric(totals?.totalReceived),
        totalOutstanding: parseNumeric(totals?.totalOutstanding),
      },
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load payments.', err);
  }
});

financeRouter.post('/payments', requireAuth, requirePermission('payments', 'create'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    patientId: z.number().int().positive(),
    paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO),
    serviceProvided: z.string().trim().min(1).max(160),
    daysOrSessions: z.number().int().min(1).max(365).default(1),
    amountRequired: z.number().min(0),
    amountReceived: z.number().min(0),
    paymentMethod: z.string().trim().min(1).max(100),
    receiptNumber: z.string().trim().min(1).max(80),
    receptionStaffName: z.string().trim().max(120).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please enter valid payment details (non-negative TSh amounts).');
    return;
  }
  const d = parsed.data;
  if (d.amountReceived > d.amountRequired) {
    sendError(res, 400, 'Amount received cannot exceed amount required (prevents negative outstanding balance).');
    return;
  }
  // Exact server-side calculation
  const outstandingBalance = Number((d.amountRequired - d.amountReceived).toFixed(2));

  try {
    const result = await db.transaction(async (tx) => {
      const [pat] = await tx.select().from(patients).where(eq(patients.id, d.patientId)).limit(1);
      if (!pat) throw new Error('PATIENT_NOT_FOUND');

      const [payment] = await tx
        .insert(payments)
        .values({
          patientId: d.patientId,
          paymentDate: d.paymentDate,
          serviceProvided: d.serviceProvided,
          daysOrSessions: d.daysOrSessions,
          amountRequired: String(d.amountRequired),
          amountReceived: String(d.amountReceived),
          outstandingBalance: String(outstandingBalance),
          paymentMethod: d.paymentMethod,
          receiptNumber: d.receiptNumber,
          receptionStaffName: d.receptionStaffName || req.staff!.fullName,
          recordedByUserId: req.staff!.id,
        })
        .returning();

      await tx
        .insert(receipts)
        .values({
          receiptNumber: d.receiptNumber,
          paymentId: payment.id,
          issuedDate: d.paymentDate,
          amount: String(d.amountReceived),
          issuedByUserId: req.staff!.id,
        })
        .onConflictDoNothing({ target: receipts.receiptNumber });

      return { payment, fileNumber: pat.fileNumber };
    });

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'record_payment',
      module: 'payments',
      recordRef: `${result.fileNumber} / ${d.receiptNumber}`,
      newValue: {
        amountRequired: d.amountRequired,
        amountReceived: d.amountReceived,
        outstandingBalance,
        paymentMethod: d.paymentMethod,
      },
    });

    res.status(201).json({
      payment: {
        ...result.payment,
        amountRequired: parseNumeric(result.payment.amountRequired),
        amountReceived: parseNumeric(result.payment.amountReceived),
        outstandingBalance: parseNumeric(result.payment.outstandingBalance),
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'PATIENT_NOT_FOUND') {
      sendError(res, 404, 'Selected patient does not exist.');
      return;
    }
    sendError(res, 500, 'Failed to record payment.', err);
  }
});

// Auditable payment adjustment (never silently edits/deletes completed payments)
financeRouter.post('/payments/:id/adjust', requireAuth, requirePermission('payments', 'create'), async (req: AuthRequest, res) => {
  const originalId = Number(req.params.id);
  const parsed = z.object({
    amountReceived: z.number().min(0),
    receiptNumber: z.string().trim().min(1).max(80),
    paymentMethod: z.string().trim().min(1).max(100),
    reason: z.string().trim().min(3).max(400),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Valid adjustment details and reason are required.');
    return;
  }
  try {
    const out = await db.transaction(async (tx) => {
      const [orig] = await tx.select().from(payments).where(eq(payments.id, originalId)).limit(1);
      if (!orig) throw new Error('NOT_FOUND');
      const [pat] = await tx.select().from(patients).where(eq(patients.id, orig.patientId)).limit(1);

      const prevBalance = parseNumeric(orig.outstandingBalance);
      if (parsed.data.amountReceived > prevBalance) {
        throw new Error('EXCEEDS_BALANCE');
      }
      const newBalance = Number((prevBalance - parsed.data.amountReceived).toFixed(2));

      const [adj] = await tx
        .insert(payments)
        .values({
          patientId: orig.patientId,
          paymentDate: todayISO(),
          serviceProvided: `${orig.serviceProvided} (Balance Settlement)`,
          daysOrSessions: 1,
          amountRequired: String(prevBalance),
          amountReceived: String(parsed.data.amountReceived),
          outstandingBalance: String(newBalance),
          paymentMethod: parsed.data.paymentMethod,
          receiptNumber: parsed.data.receiptNumber,
          receptionStaffName: req.staff!.fullName,
          recordedByUserId: req.staff!.id,
          isAdjustment: true,
          adjustmentOfPaymentId: orig.id,
          adjustmentReason: parsed.data.reason,
        })
        .returning();

      return { adj, fileNumber: pat?.fileNumber ?? String(orig.patientId) };
    });

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'payment_adjustment',
      module: 'payments',
      recordRef: `${out.fileNumber} / ${parsed.data.receiptNumber}`,
      newValue: { amountReceived: parsed.data.amountReceived, reason: parsed.data.reason },
    });

    res.status(201).json({ adjustment: out.adj });
  } catch (err) {
    const m = err instanceof Error ? err.message : '';
    if (m === 'NOT_FOUND') sendError(res, 404, 'Original payment not found.');
    else if (m === 'EXCEEDS_BALANCE') sendError(res, 400, 'Settlement amount exceeds the remaining outstanding balance.');
    else sendError(res, 500, 'Failed to record payment adjustment.', err);
  }
});

// ── Cash Handovers & Reconciliation ─────────────────────────────────────────
financeRouter.get('/cash-handovers', requireAuth, requirePermission('cash_handovers', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(cashHandovers)
      .orderBy(desc(cashHandovers.handoverDate), desc(cashHandovers.id))
      .limit(300);

    const history = await db
      .select()
      .from(cashReconciliations)
      .orderBy(desc(cashReconciliations.createdAt))
      .limit(200);

    res.json({
      handovers: rows.map((r) => ({
        ...r,
        amountHandedOver: parseNumeric(r.amountHandedOver),
        amountCounted: r.amountCounted !== null ? parseNumeric(r.amountCounted) : null,
        difference: r.difference !== null ? parseNumeric(r.difference) : null,
      })),
      reconciliationHistory: history.map((h) => ({
        ...h,
        previousCounted: h.previousCounted !== null ? parseNumeric(h.previousCounted) : null,
        newCounted: parseNumeric(h.newCounted),
        previousDifference: h.previousDifference !== null ? parseNumeric(h.previousDifference) : null,
        newDifference: parseNumeric(h.newDifference),
      })),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load cash handovers.', err);
  }
});

financeRouter.post('/cash-handovers', requireAuth, requirePermission('cash_handovers', 'create'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    handoverDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO),
    receiptNumber: z.string().trim().min(1).max(80),
    amountHandedOver: z.number().min(0),
    receptionStaffName: z.string().trim().max(120).optional().default(''),
    notes: z.string().trim().max(400).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please enter valid cash handover details.');
    return;
  }
  const d = parsed.data;
  try {
    const created = await db.transaction(async (tx) => {
      const recordNumber = await generateNextCashHandoverNumber();
      const [row] = await tx
        .insert(cashHandovers)
        .values({
          recordNumber,
          handoverDate: d.handoverDate,
          receiptNumber: d.receiptNumber,
          amountHandedOver: String(d.amountHandedOver),
          amountCounted: null,
          difference: null,
          receptionStaffName: d.receptionStaffName || req.staff!.fullName,
          receptionUserId: req.staff!.id,
          status: 'pending',
          notes: d.notes,
        })
        .returning();
      return row;
    });

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_cash_handover',
      module: 'cash_handovers',
      recordRef: created.recordNumber,
      newValue: { amountHandedOver: d.amountHandedOver, receiptNumber: d.receiptNumber },
    });

    res.status(201).json({ handover: created });
  } catch (err) {
    sendError(res, 500, 'Failed to record cash handover.', err);
  }
});

// Reconcile cash handover (Separation of duties: Reception CANNOT reconcile/approve their own handover!)
financeRouter.post('/cash-handovers/:id/reconcile', requireAuth, requirePermission('cash_handovers', 'approve'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({
    amountCounted: z.number().min(0),
    reason: z.string().trim().max(400).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please provide a valid counted amount.');
    return;
  }
  const s = req.staff!;
  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(cashHandovers).where(eq(cashHandovers.id, id)).limit(1);
      if (!existing) throw new Error('NOT_FOUND');

      // Separation of duties: Reception staff who handed over cannot reconcile their own handover
      if (existing.receptionUserId === s.id && s.roleCode !== 'administrator') {
        throw new Error('SELF_RECONCILE');
      }

      const handedOver = parseNumeric(existing.amountHandedOver);
      const counted = parsed.data.amountCounted;
      const difference = Number((handedOver - counted).toFixed(2));
      const newStatus = difference === 0 ? 'reconciled' : 'discrepancy';

      await tx.insert(cashReconciliations).values({
        handoverId: existing.id,
        previousCounted: existing.amountCounted,
        newCounted: String(counted),
        previousDifference: existing.difference,
        newDifference: String(difference),
        reason: parsed.data.reason || (existing.amountCounted !== null ? 'Recount adjustment' : 'Initial reconciliation'),
        reconciledByUserId: s.id,
      });

      const [updated] = await tx
        .update(cashHandovers)
        .set({
          amountCounted: String(counted),
          difference: String(difference),
          accountantName: s.fullName,
          accountantUserId: s.id,
          status: newStatus,
          updatedAt: new Date(),
        })
        .where(eq(cashHandovers.id, id))
        .returning();

      return { updated, existing, difference };
    });

    await logAudit({
      userId: s.id,
      userName: s.fullName,
      userRole: s.roleCode ?? '',
      action: 'reconcile_cash_handover',
      module: 'cash_handovers',
      recordRef: result.existing.recordNumber,
      previousValue: {
        amountCounted: result.existing.amountCounted,
        difference: result.existing.difference,
      },
      newValue: {
        amountCounted: parsed.data.amountCounted,
        difference: result.difference,
        status: result.updated.status,
      },
      decision: result.updated.status,
    });

    res.json({
      handover: {
        ...result.updated,
        amountHandedOver: parseNumeric(result.updated.amountHandedOver),
        amountCounted: parseNumeric(result.updated.amountCounted),
        difference: parseNumeric(result.updated.difference),
      },
    });
  } catch (err) {
    const m = err instanceof Error ? err.message : '';
    if (m === 'NOT_FOUND') sendError(res, 404, 'Cash handover record not found.');
    else if (m === 'SELF_RECONCILE') sendError(res, 403, 'Separation of duties: You cannot reconcile your own cash handover.');
    else sendError(res, 500, 'Failed to reconcile cash handover.', err);
  }
});

// ── Expenses & Approval Workflow (Strict Separation of Duties) ──────────────
financeRouter.get('/expenses', requireAuth, requirePermission('expenses', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(expenses)
      .orderBy(desc(expenses.expenseDate), desc(expenses.id))
      .limit(300);

    const approvals = await db
      .select()
      .from(expenseApprovals)
      .orderBy(desc(expenseApprovals.decidedAt))
      .limit(300);

    res.json({
      expenses: rows.map((r) => ({ ...r, amount: parseNumeric(r.amount) })),
      approvals: approvals.map((a) => ({ ...a, amountAtDecision: parseNumeric(a.amountAtDecision) })),
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load expenses.', err);
  }
});

financeRouter.post('/expenses', requireAuth, requirePermission('expenses', 'create'), async (req: AuthRequest, res) => {
  const s = req.staff!;
  // Extra guard: Coordinator cannot create expense requests by default (Unresolved #8 safe default)
  if (s.roleCode === 'coordinator') {
    sendError(res, 403, 'Coordinator reviews and approves expense requests submitted by other staff.');
    return;
  }
  const parsed = z.object({
    expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO),
    category: z.string().trim().min(1).max(120),
    description: z.string().trim().min(2).max(500),
    amount: z.number().positive(),
    evidenceNumber: z.string().trim().max(80).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please enter valid expense details and a positive TSh amount.');
    return;
  }
  const d = parsed.data;
  try {
    const created = await db.transaction(async (tx) => {
      const recordNumber = await generateNextExpenseNumber();
      const [row] = await tx
        .insert(expenses)
        .values({
          recordNumber,
          expenseDate: d.expenseDate,
          category: d.category,
          description: d.description,
          amount: String(d.amount),
          requestingStaffName: s.fullName,
          requesterUserId: s.id,
          approvalStatus: 'Inasubiri',
          evidenceNumber: d.evidenceNumber,
        })
        .returning();
      return row;
    });

    await logAudit({
      userId: s.id,
      userName: s.fullName,
      userRole: s.roleCode ?? '',
      action: 'create_expense_request',
      module: 'expenses',
      recordRef: created.recordNumber,
      newValue: { category: d.category, amount: d.amount, status: 'Inasubiri' },
    });

    res.status(201).json({ expense: { ...created, amount: parseNumeric(created.amount) } });
  } catch (err) {
    sendError(res, 500, 'Failed to submit expense request.', err);
  }
});

financeRouter.post('/expenses/:id/decide', requireAuth, async (req: AuthRequest, res) => {
  const s = req.staff!;
  const id = Number(req.params.id);
  const parsed = z.object({
    decision: z.enum(['Imeidhinishwa', 'Imekataliwa']),
    reason: z.string().trim().max(500).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid decision payload.');
    return;
  }
  const neededAction = parsed.data.decision === 'Imeidhinishwa' ? 'approve' : 'reject';
  if (s.status !== 'active' || !s.permissions.has(`expenses:${neededAction}`)) {
    sendError(res, 403, `Forbidden: Your role does not have permission to ${neededAction} expenses.`);
    return;
  }
  if (parsed.data.decision === 'Imekataliwa' && parsed.data.reason.length < 3) {
    sendError(res, 400, 'Please provide a clear reason when rejecting an expense request.');
    return;
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [exp] = await tx.select().from(expenses).where(eq(expenses.id, id)).limit(1);
      if (!exp) throw new Error('NOT_FOUND');

      // STRICT SEPARATION OF DUTIES: requester can NEVER approve or reject their own expense!
      if (exp.requesterUserId === s.id) {
        throw new Error('SELF_APPROVAL');
      }

      if (exp.approvalStatus !== 'Inasubiri') {
        throw new Error('ALREADY_DECIDED');
      }

      const [updated] = await tx
        .update(expenses)
        .set({
          approvalStatus: parsed.data.decision,
          coordinatorName: s.fullName,
          coordinatorUserId: s.id,
          rejectionReason: parsed.data.decision === 'Imekataliwa' ? parsed.data.reason : '',
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, id))
        .returning();

      await tx.insert(expenseApprovals).values({
        expenseId: exp.id,
        decision: parsed.data.decision,
        decidedByUserId: s.id,
        decidedByName: s.fullName,
        amountAtDecision: exp.amount,
        reason: parsed.data.reason,
      });

      return { updated, exp };
    });

    await logAudit({
      userId: s.id,
      userName: s.fullName,
      userRole: s.roleCode ?? '',
      action: parsed.data.decision === 'Imeidhinishwa' ? 'approve_expense' : 'reject_expense',
      module: 'expenses',
      recordRef: result.exp.recordNumber,
      previousValue: { status: result.exp.approvalStatus },
      newValue: { status: parsed.data.decision, amount: parseNumeric(result.exp.amount), reason: parsed.data.reason },
      decision: parsed.data.decision,
    });

    res.json({ expense: { ...result.updated, amount: parseNumeric(result.updated.amount) } });
  } catch (err) {
    const m = err instanceof Error ? err.message : '';
    if (m === 'NOT_FOUND') sendError(res, 404, 'Expense request not found.');
    else if (m === 'SELF_APPROVAL') sendError(res, 403, 'Separation of duties: You cannot approve or reject your own expense request.');
    else if (m === 'ALREADY_DECIDED') sendError(res, 409, 'This expense request has already been decided.');
    else sendError(res, 500, 'Failed to process expense decision.', err);
  }
});
