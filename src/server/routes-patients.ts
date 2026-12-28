import { Router } from 'express';
import { asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  attendants,
  auditLogs,
  collectorFeedback,
  nextOfKin,
  patientEditRequests,
  patientFeedback,
  patients,
  payments,
  systemSettings,
} from '../db/schema.ts';
import {
  hasPerm,
  logAudit,
  requireActive,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import { generateNextFileNumber, sendError, todayISO } from './helpers.ts';
import { PROTECTED_PATIENT_FIELDS } from '../shared/constants.ts';

export const patientsRouter = Router();

// Minimal patient selector for feedback / appointments / spiritual care (minimum necessary info)
patientsRouter.get('/patients/minimal', requireAuth, requireActive, async (req: AuthRequest, res) => {
  const s = req.staff!;
  const allowed =
    hasPerm(s, 'patients', 'view') ||
    hasPerm(s, 'patient_feedback', 'view') ||
    hasPerm(s, 'collector_feedback', 'view') ||
    hasPerm(s, 'appointments', 'view') ||
    hasPerm(s, 'spiritual_care', 'view') ||
    hasPerm(s, 'payments', 'view');
  if (!allowed) {
    sendError(res, 403, 'Not authorized to list patient references.');
    return;
  }
  try {
    const rows = await db
      .select({
        id: patients.id,
        fileNumber: patients.fileNumber,
        fullName: patients.fullName,
        assignedAttendantId: patients.assignedAttendantId,
      })
      .from(patients)
      .orderBy(desc(patients.id))
      .limit(500);
    res.json({ patients: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load patient references.', err);
  }
});

// Main Patient List: STRICTLY displays ONLY File Number, Patient Name, Reception Staff Member
patientsRouter.get('/patients', requireAuth, requirePermission('patients', 'view'), async (req: AuthRequest, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(5, Number(req.query.limit ?? 25) || 25));
    const offset = (page - 1) * limit;

    const whereClause = q
      ? or(
          ilike(patients.fileNumber, `%${q}%`),
          ilike(patients.fullName, `%${q}%`),
          ilike(patients.receptionStaffName, `%${q}%`)
        )
      : undefined;

    const [rows, countRes] = await Promise.all([
      whereClause
        ? db
            .select({
              id: patients.id,
              fileNumber: patients.fileNumber,
              fullName: patients.fullName,
              receptionStaffName: patients.receptionStaffName,
            })
            .from(patients)
            .where(whereClause)
            .orderBy(desc(patients.id))
            .limit(limit)
            .offset(offset)
        : db
            .select({
              id: patients.id,
              fileNumber: patients.fileNumber,
              fullName: patients.fullName,
              receptionStaffName: patients.receptionStaffName,
            })
            .from(patients)
            .orderBy(desc(patients.id))
            .limit(limit)
            .offset(offset),
      whereClause
        ? db.select({ total: sql<number>`count(*)::int` }).from(patients).where(whereClause)
        : db.select({ total: sql<number>`count(*)::int` }).from(patients),
    ]);

    res.json({
      patients: rows,
      total: countRes[0]?.total ?? 0,
      page,
      limit,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to fetch patients.', err);
  }
});

// Patient Profile (permission-scoped related records)
patientsRouter.get('/patients/:id', requireAuth, requirePermission('patients', 'view'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    sendError(res, 400, 'Invalid patient ID.');
    return;
  }
  const s = req.staff!;
  try {
    const [patient] = await db.select().from(patients).where(eq(patients.id, id)).limit(1);
    if (!patient) {
      sendError(res, 404, 'Patient not found.');
      return;
    }

    let assignedAttendant = null;
    if (patient.assignedAttendantId) {
      const [att] = await db
        .select()
        .from(attendants)
        .where(eq(attendants.id, patient.assignedAttendantId))
        .limit(1);
      assignedAttendant = att ?? null;
    }

    const nok = hasPerm(s, 'next_of_kin', 'view')
      ? (await db.select().from(nextOfKin).where(eq(nextOfKin.patientId, id)).limit(1))[0] ?? null
      : null;

    const paymentHistory = hasPerm(s, 'payments', 'view')
      ? await db.select().from(payments).where(eq(payments.patientId, id)).orderBy(desc(payments.paymentDate))
      : [];

    const pFeedback = hasPerm(s, 'patient_feedback', 'view')
      ? await db.select().from(patientFeedback).where(eq(patientFeedback.patientId, id)).orderBy(desc(patientFeedback.departureDate))
      : [];

    const cFeedback = hasPerm(s, 'collector_feedback', 'view')
      ? await db.select().from(collectorFeedback).where(eq(collectorFeedback.patientId, id)).orderBy(desc(collectorFeedback.feedbackDate))
      : [];

    const editRequests =
      hasPerm(s, 'patient_edits', 'view') || s.roleCode === 'administrator'
        ? await db.select().from(patientEditRequests).where(eq(patientEditRequests.patientId, id)).orderBy(desc(patientEditRequests.createdAt))
        : [];

    const activity =
      s.roleCode === 'administrator' || s.roleCode === 'reception'
        ? await db.select().from(auditLogs).where(eq(auditLogs.recordRef, patient.fileNumber)).orderBy(desc(auditLogs.createdAt)).limit(25)
        : [];

    res.json({
      patient,
      assignedAttendant,
      nextOfKin: nok,
      payments: paymentHistory,
      patientFeedback: pFeedback,
      collectorFeedback: cFeedback,
      editRequests,
      activity,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load patient profile.', err);
  }
});

const patientSchema = z.object({
  arrivalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO),
  arrivalTime: z.string().max(10).optional().default(''),
  fullName: z.string().trim().min(2).max(160),
  age: z.union([z.number().int().min(0).max(130), z.null()]).optional().default(null),
  serviceCategory: z.string().trim().min(1).max(60),
  maritalStatus: z.string().max(60).optional().default(''),
  phone: z.string().max(40).optional().default(''),
  address: z.string().max(200).optional().default(''),
  parish: z.string().max(160).optional().default(''),
  problemReason: z.string().max(1500).optional().default(''),
  referredBy: z.string().max(160).optional().default(''),
  referralSource: z.string().max(120).optional().default(''),
  otherReferralDetails: z.string().max(300).optional().default(''),
  spouseName: z.string().max(160).optional().default(''),
  spouseAge: z.union([z.number().int().min(0).max(130), z.null()]).optional().default(null),
  spousePhone: z.string().max(40).optional().default(''),
  spouseProblemReason: z.string().max(1000).optional().default(''),
  receptionStaffName: z.string().max(120).optional().default(''),
  assignedAttendantId: z.union([z.number().int().positive(), z.null()]).optional().default(null),
  // Optional initial Next of Kin (2 records)
  nok1Name: z.string().max(160).optional().default(''),
  nok1Relationship: z.string().max(80).optional().default(''),
  nok1Phone: z.string().max(40).optional().default(''),
  nok1Address: z.string().max(200).optional().default(''),
  nok2Name: z.string().max(160).optional().default(''),
  nok2Relationship: z.string().max(80).optional().default(''),
  nok2Phone: z.string().max(40).optional().default(''),
  nok2Address: z.string().max(200).optional().default(''),
});

// Register Patient (atomic sequential MH-XXXX generation)
patientsRouter.post('/patients', requireAuth, requirePermission('patients', 'create'), async (req: AuthRequest, res) => {
  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please fill in all required patient registration fields accurately.');
    return;
  }
  const d = parsed.data;
  try {
    const created = await db.transaction(async (tx) => {
      const fileNumber = await generateNextFileNumber();
      const [pat] = await tx
        .insert(patients)
        .values({
          fileNumber,
          arrivalDate: d.arrivalDate,
          arrivalTime: d.arrivalTime,
          fullName: d.fullName,
          age: d.age,
          serviceCategory: d.serviceCategory,
          maritalStatus: d.maritalStatus,
          phone: d.phone,
          address: d.address,
          parish: d.parish,
          problemReason: d.problemReason,
          referredBy: d.referredBy,
          referralSource: d.referralSource,
          otherReferralDetails: d.otherReferralDetails,
          spouseName: d.spouseName,
          spouseAge: d.spouseAge,
          spousePhone: d.spousePhone,
          spouseProblemReason: d.spouseProblemReason,
          receptionStaffName: d.receptionStaffName || req.staff!.fullName,
          receptionUserId: req.staff!.id,
          assignedAttendantId: d.assignedAttendantId,
          status: 'active',
          createdByUserId: req.staff!.id,
        })
        .returning();

      if (d.nok1Name || d.nok2Name || d.nok1Phone || d.nok2Phone) {
        await tx.insert(nextOfKin).values({
          patientId: pat.id,
          nok1Name: d.nok1Name,
          nok1Relationship: d.nok1Relationship,
          nok1Phone: d.nok1Phone,
          nok1Address: d.nok1Address,
          nok2Name: d.nok2Name,
          nok2Relationship: d.nok2Relationship,
          nok2Phone: d.nok2Phone,
          nok2Address: d.nok2Address,
          updatedByUserId: req.staff!.id,
        });
      }
      return pat;
    });

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'register_patient',
      module: 'patients',
      recordRef: created.fileNumber,
      newValue: { fileNumber: created.fileNumber, fullName: created.fullName, serviceCategory: created.serviceCategory },
    });

    res.status(201).json({ patient: created });
  } catch (err) {
    sendError(res, 500, 'Failed to register patient.', err);
  }
});

// Edit Patient (protects formal identifiers; non-admins trigger approval request for protected fields!)
patientsRouter.patch('/patients/:id', requireAuth, requirePermission('patients', 'edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    sendError(res, 400, 'Invalid patient ID.');
    return;
  }
  const s = req.staff!;
  const parsed = patientSchema.partial().extend({
    status: z.enum(['active', 'discharged', 'archived']).optional(),
    editReason: z.string().max(400).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid patient update fields.');
    return;
  }
  try {
    const [existing] = await db.select().from(patients).where(eq(patients.id, id)).limit(1);
    if (!existing) {
      sendError(res, 404, 'Patient not found.');
      return;
    }

    const { editReason, nok1Name, nok1Relationship, nok1Phone, nok1Address, nok2Name, nok2Relationship, nok2Phone, nok2Address, ...patientUpdates } = parsed.data;
    void nok1Name; void nok1Relationship; void nok1Phone; void nok1Address; void nok2Name; void nok2Relationship; void nok2Phone; void nok2Address;

    // Load configurable protected fields
    const [protectedSetting] = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, 'patient_protected_fields'))
      .limit(1);
    const protectedList: string[] = Array.isArray(protectedSetting?.value)
      ? (protectedSetting.value as string[])
      : [...PROTECTED_PATIENT_FIELDS];

    const isAdmin = s.roleCode === 'administrator';
    const touchesProtected = Object.entries(patientUpdates).some(([k, v]) => {
      if (!protectedList.includes(k)) return false;
      const prevVal = (existing as Record<string, unknown>)[k];
      return v !== undefined && String(v ?? '') !== String(prevVal ?? '');
    });

    if (!isAdmin && touchesProtected) {
      // Leave original record UNCHANGED and create a pending edit request
      const prevSnap: Record<string, unknown> = {};
      const nextSnap: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patientUpdates)) {
        const prevVal = (existing as Record<string, unknown>)[k];
        if (v !== undefined && String(v ?? '') !== String(prevVal ?? '')) {
          prevSnap[k] = prevVal ?? null;
          nextSnap[k] = v;
        }
      }
      const [editReq] = await db
        .insert(patientEditRequests)
        .values({
          patientId: id,
          requestedByUserId: s.id,
          previousValues: prevSnap,
          proposedValues: nextSnap,
          reason: editReason || 'Formal field amendment requested.',
          status: 'pending',
        })
        .returning();

      await logAudit({
        userId: s.id,
        userName: s.fullName,
        userRole: s.roleCode ?? '',
        action: 'request_patient_edit',
        module: 'patient_edits',
        recordRef: existing.fileNumber,
        previousValue: prevSnap,
        newValue: nextSnap,
        decision: 'pending',
      });

      res.status(202).json({
        approvalRequired: true,
        editRequest: editReq,
        message: 'Formal patient details require approval. The original record remains unchanged until approved.',
      });
      return;
    }

    const [updated] = await db
      .update(patients)
      .set({ ...patientUpdates, updatedAt: new Date() })
      .where(eq(patients.id, id))
      .returning();

    await logAudit({
      userId: s.id,
      userName: s.fullName,
      userRole: s.roleCode ?? '',
      action: 'edit_patient',
      module: 'patients',
      recordRef: existing.fileNumber,
      previousValue: existing,
      newValue: updated,
    });

    res.json({ approvalRequired: false, patient: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update patient record.', err);
  }
});

// Patient Edit Requests (view & approve/reject with configurable authority)
patientsRouter.get('/patient-edit-requests', requireAuth, requirePermission('patient_edits', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: patientEditRequests.id,
        patientId: patientEditRequests.patientId,
        fileNumber: patients.fileNumber,
        patientName: patients.fullName,
        previousValues: patientEditRequests.previousValues,
        proposedValues: patientEditRequests.proposedValues,
        reason: patientEditRequests.reason,
        status: patientEditRequests.status,
        reviewNote: patientEditRequests.reviewNote,
        createdAt: patientEditRequests.createdAt,
        reviewedAt: patientEditRequests.reviewedAt,
      })
      .from(patientEditRequests)
      .innerJoin(patients, eq(patientEditRequests.patientId, patients.id))
      .orderBy(desc(patientEditRequests.createdAt));
    res.json({ requests: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load edit requests.', err);
  }
});

patientsRouter.post('/patient-edit-requests/:id/decide', requireAuth, requireActive, async (req: AuthRequest, res) => {
  const s = req.staff!;
  const id = Number(req.params.id);
  const parsed = z.object({
    decision: z.enum(['approved', 'rejected']),
    reviewNote: z.string().max(400).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid decision payload.');
    return;
  }

  try {
    // Check configurable approval authority from system_settings
    const [authSetting] = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, 'patient_edit_approval_authority'))
      .limit(1);
    const allowedRoles: string[] = Array.isArray(authSetting?.value)
      ? (authSetting.value as string[])
      : ['administrator'];
    if (!s.roleCode || !allowedRoles.includes(s.roleCode)) {
      sendError(res, 403, 'You are not configured as an approval authority for formal patient edits.');
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [editReq] = await tx
        .select()
        .from(patientEditRequests)
        .where(eq(patientEditRequests.id, id))
        .limit(1);
      if (!editReq) throw new Error('NOT_FOUND');
      if (editReq.status !== 'pending') throw new Error('ALREADY_DECIDED');
      if (editReq.requestedByUserId === s.id && s.roleCode !== 'administrator') {
        throw new Error('SELF_APPROVAL');
      }

      const [patient] = await tx
        .select()
        .from(patients)
        .where(eq(patients.id, editReq.patientId))
        .limit(1);

      if (parsed.data.decision === 'approved' && patient) {
        const proposed = editReq.proposedValues as Record<string, unknown>;
        const safePatch: Record<string, unknown> = { updatedAt: new Date() };
        const allowedKeys = [
          'arrivalDate', 'arrivalTime', 'fullName', 'age', 'serviceCategory',
          'maritalStatus', 'phone', 'address', 'parish', 'problemReason',
          'referredBy', 'referralSource', 'otherReferralDetails',
          'spouseName', 'spouseAge', 'spousePhone', 'spouseProblemReason',
        ];
        for (const k of allowedKeys) {
          if (k in proposed) safePatch[k] = proposed[k];
        }
        await tx.update(patients).set(safePatch).where(eq(patients.id, patient.id));
      }

      const [updatedReq] = await tx
        .update(patientEditRequests)
        .set({
          status: parsed.data.decision,
          reviewedByUserId: s.id,
          reviewNote: parsed.data.reviewNote,
          reviewedAt: new Date(),
        })
        .where(eq(patientEditRequests.id, id))
        .returning();

      return { updatedReq, fileNumber: patient?.fileNumber ?? String(editReq.patientId), prev: editReq.previousValues, next: editReq.proposedValues };
    });

    await logAudit({
      userId: s.id,
      userName: s.fullName,
      userRole: s.roleCode ?? '',
      action: `patient_edit_${parsed.data.decision}`,
      module: 'patient_edits',
      recordRef: result.fileNumber,
      previousValue: result.prev,
      newValue: result.next,
      decision: parsed.data.decision,
    });

    res.json({ request: result.updatedReq });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') sendError(res, 404, 'Edit request not found.');
    else if (msg === 'ALREADY_DECIDED') sendError(res, 409, 'This edit request has already been decided.');
    else if (msg === 'SELF_APPROVAL') sendError(res, 403, 'You cannot approve your own edit request.');
    else sendError(res, 500, 'Failed to process edit request.', err);
  }
});

// ── Next of Kin (2 records per patient) ─────────────────────────────────────
patientsRouter.get('/next-of-kin', requireAuth, requirePermission('next_of_kin', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: nextOfKin.id,
        patientId: patients.id,
        fileNumber: patients.fileNumber,
        patientName: patients.fullName,
        nok1Name: nextOfKin.nok1Name,
        nok1Relationship: nextOfKin.nok1Relationship,
        nok1Phone: nextOfKin.nok1Phone,
        nok1Address: nextOfKin.nok1Address,
        nok2Name: nextOfKin.nok2Name,
        nok2Relationship: nextOfKin.nok2Relationship,
        nok2Phone: nextOfKin.nok2Phone,
        nok2Address: nextOfKin.nok2Address,
        updatedAt: nextOfKin.updatedAt,
      })
      .from(patients)
      .leftJoin(nextOfKin, eq(patients.id, nextOfKin.patientId))
      .orderBy(asc(patients.fileNumber));
    res.json({ nextOfKin: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load Next of Kin records.', err);
  }
});

patientsRouter.put('/next-of-kin/:patientId', requireAuth, requirePermission('next_of_kin', 'edit'), async (req: AuthRequest, res) => {
  const patientId = Number(req.params.patientId);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    sendError(res, 400, 'Invalid patient ID.');
    return;
  }
  const parsed = z.object({
    nok1Name: z.string().trim().max(160).default(''),
    nok1Relationship: z.string().trim().max(80).default(''),
    nok1Phone: z.string().trim().max(40).default(''),
    nok1Address: z.string().trim().max(200).default(''),
    nok2Name: z.string().trim().max(160).default(''),
    nok2Relationship: z.string().trim().max(80).default(''),
    nok2Phone: z.string().trim().max(40).default(''),
    nok2Address: z.string().trim().max(200).default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid Next of Kin details.');
    return;
  }
  try {
    const [pat] = await db.select().from(patients).where(eq(patients.id, patientId)).limit(1);
    if (!pat) {
      sendError(res, 404, 'Patient not found.');
      return;
    }
    const [saved] = await db
      .insert(nextOfKin)
      .values({ patientId, ...parsed.data, updatedByUserId: req.staff!.id, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: nextOfKin.patientId,
        set: { ...parsed.data, updatedByUserId: req.staff!.id, updatedAt: new Date() },
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'upsert_next_of_kin',
      module: 'next_of_kin',
      recordRef: pat.fileNumber,
      newValue: parsed.data,
    });
    res.json({ nextOfKin: saved });
  } catch (err) {
    sendError(res, 500, 'Failed to save Next of Kin.', err);
  }
});
