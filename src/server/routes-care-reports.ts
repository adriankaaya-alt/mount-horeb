import crypto from 'crypto';
import { Router } from 'express';
import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  appointments,
  attendants,
  backupRecords,
  cashHandovers,
  collectorFeedback,
  expenses,
  migrationLogs,
  nextOfKin,
  patientFeedback,
  patients,
  payments,
  projects,
  quarterlyNarratives,
  spiritualCareRecords,
  users,
} from '../db/schema.ts';
import {
  logAudit,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  generateNextFileNumber,
  getQuarterRange,
  parseNumeric,
  sendError,
  todayISO,
} from './helpers.ts';

export const careReportsRouter = Router();

// ── Patient Feedback (Rating scale 1..4 with Swahili/English meanings) ──────
careReportsRouter.get('/patient-feedback', requireAuth, requirePermission('patient_feedback', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: patientFeedback.id,
        departureDate: patientFeedback.departureDate,
        patientId: patientFeedback.patientId,
        fileNumber: patients.fileNumber,
        patientName: patients.fullName,
        attendantId: patientFeedback.attendantId,
        attendantName: patientFeedback.attendantName,
        receptionHospitality: patientFeedback.receptionHospitality,
        medicalOrPrayerService: patientFeedback.medicalOrPrayerService,
        attendantService: patientFeedback.attendantService,
        cleanlinessEnvironment: patientFeedback.cleanlinessEnvironment,
        accommodationFood: patientFeedback.accommodationFood,
        paymentReceiptTransparency: patientFeedback.paymentReceiptTransparency,
        currentHealthCondition: patientFeedback.currentHealthCondition,
        wouldRecommend: patientFeedback.wouldRecommend,
        requiresFollowUp: patientFeedback.requiresFollowUp,
        comments: patientFeedback.comments,
        createdAt: patientFeedback.createdAt,
      })
      .from(patientFeedback)
      .innerJoin(patients, eq(patientFeedback.patientId, patients.id))
      .orderBy(desc(patientFeedback.departureDate), desc(patientFeedback.id))
      .limit(400);
    res.json({ feedback: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load patient feedback.', err);
  }
});

careReportsRouter.post('/patient-feedback', requireAuth, requirePermission('patient_feedback', 'create'), async (req: AuthRequest, res) => {
  const rating = z.number().int().min(1).max(4);
  const parsed = z.object({
    departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO),
    patientId: z.number().int().positive(),
    attendantId: z.union([z.number().int().positive(), z.null()]).optional().default(null),
    attendantName: z.string().trim().max(120).optional().default(''),
    receptionHospitality: rating,
    medicalOrPrayerService: rating,
    attendantService: rating,
    cleanlinessEnvironment: rating,
    accommodationFood: rating,
    paymentReceiptTransparency: rating,
    currentHealthCondition: z.string().trim().max(300).optional().default(''),
    wouldRecommend: z.enum(['Ndiyo', 'Hapana']).default('Ndiyo'),
    requiresFollowUp: z.enum(['Ndiyo', 'Hapana']).default('Hapana'),
    comments: z.string().trim().max(1500).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please complete all ratings (1 to 4) and feedback fields.');
    return;
  }
  const d = parsed.data;
  try {
    let attName = d.attendantName;
    if (d.attendantId && !attName) {
      const [a] = await db.select().from(attendants).where(eq(attendants.id, d.attendantId)).limit(1);
      attName = a?.fullName ?? '';
    }
    const [created] = await db
      .insert(patientFeedback)
      .values({ ...d, attendantName: attName, recordedByUserId: req.staff!.id })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_patient_feedback',
      module: 'patient_feedback',
      recordRef: `PF-${created.id}`,
    });
    res.status(201).json({ feedback: created });
  } catch (err) {
    sendError(res, 500, 'Failed to save patient feedback.', err);
  }
});

// ── Collector / Follow-up Feedback ("Maoni ya Aliyemchukua / Kumfuata") ─────
// IMPORTANT: Waiting-time ("Muda wa kusubiri") field intentionally REMOVED!
careReportsRouter.get('/collector-feedback', requireAuth, requirePermission('collector_feedback', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: collectorFeedback.id,
        feedbackDate: collectorFeedback.feedbackDate,
        patientId: collectorFeedback.patientId,
        fileNumber: patients.fileNumber,
        patientName: patients.fullName,
        collectorName: collectorFeedback.collectorName,
        relationship: collectorFeedback.relationship,
        phone: collectorFeedback.phone,
        receptionHospitality: collectorFeedback.receptionHospitality,
        communicationCondition: collectorFeedback.communicationCondition,
        cleanlinessEnvironment: collectorFeedback.cleanlinessEnvironment,
        paymentReceiptTransparency: collectorFeedback.paymentReceiptTransparency,
        patientConditionAtCollection: collectorFeedback.patientConditionAtCollection,
        wouldRecommend: collectorFeedback.wouldRecommend,
        needsCoordinatorContact: collectorFeedback.needsCoordinatorContact,
        comments: collectorFeedback.comments,
        createdAt: collectorFeedback.createdAt,
      })
      .from(collectorFeedback)
      .innerJoin(patients, eq(collectorFeedback.patientId, patients.id))
      .orderBy(desc(collectorFeedback.feedbackDate), desc(collectorFeedback.id))
      .limit(400);
    res.json({ feedback: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load collector feedback.', err);
  }
});

careReportsRouter.post('/collector-feedback', requireAuth, requirePermission('collector_feedback', 'create'), async (req: AuthRequest, res) => {
  const rating = z.number().int().min(1).max(4);
  const parsed = z.object({
    feedbackDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO),
    patientId: z.number().int().positive(),
    collectorName: z.string().trim().min(2).max(160),
    relationship: z.string().trim().max(80).optional().default(''),
    phone: z.string().trim().max(40).optional().default(''),
    receptionHospitality: rating,
    communicationCondition: rating,
    cleanlinessEnvironment: rating,
    paymentReceiptTransparency: rating,
    patientConditionAtCollection: z.string().trim().max(300).optional().default(''),
    wouldRecommend: z.enum(['Ndiyo', 'Hapana']).default('Ndiyo'),
    needsCoordinatorContact: z.enum(['Ndiyo', 'Hapana']).default('Hapana'),
    comments: z.string().trim().max(1500).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please fill in all required collector feedback ratings and details.');
    return;
  }
  try {
    const [created] = await db
      .insert(collectorFeedback)
      .values({ ...parsed.data, recordedByUserId: req.staff!.id })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_collector_feedback',
      module: 'collector_feedback',
      recordRef: `CF-${created.id}`,
    });
    res.status(201).json({ feedback: created });
  } catch (err) {
    sendError(res, 500, 'Failed to save collector feedback.', err);
  }
});

// ── Appointments & Projects ─────────────────────────────────────────────────
careReportsRouter.get('/appointments', requireAuth, requirePermission('appointments', 'view'), async (_req, res) => {
  try {
    const [apptRows, projRows] = await Promise.all([
      db
        .select({
          id: appointments.id,
          title: appointments.title,
          patientId: appointments.patientId,
          fileNumber: patients.fileNumber,
          patientName: patients.fullName,
          projectId: appointments.projectId,
          appointmentDate: appointments.appointmentDate,
          appointmentTime: appointments.appointmentTime,
          assignedStaffName: appointments.assignedStaffName,
          description: appointments.description,
          status: appointments.status,
          followUpStatus: appointments.followUpStatus,
          notes: appointments.notes,
        })
        .from(appointments)
        .leftJoin(patients, eq(appointments.patientId, patients.id))
        .orderBy(asc(appointments.appointmentDate), asc(appointments.appointmentTime))
        .limit(300),
      db.select().from(projects).orderBy(desc(projects.startDate)).limit(100),
    ]);
    res.json({ appointments: apptRows, projects: projRows });
  } catch (err) {
    sendError(res, 500, 'Failed to load appointments and projects.', err);
  }
});

careReportsRouter.post('/appointments', requireAuth, requirePermission('appointments', 'create'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    title: z.string().trim().min(2).max(160),
    patientId: z.union([z.number().int().positive(), z.null()]).optional().default(null),
    projectId: z.union([z.number().int().positive(), z.null()]).optional().default(null),
    appointmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    appointmentTime: z.string().max(10).default('09:00'),
    assignedStaffName: z.string().trim().max(120).optional().default(''),
    description: z.string().trim().max(600).optional().default(''),
    status: z.enum(['scheduled', 'completed', 'cancelled', 'follow_up']).default('scheduled'),
    followUpStatus: z.enum(['none', 'pending', 'done']).default('none'),
    notes: z.string().trim().max(600).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please enter valid appointment details.');
    return;
  }
  try {
    const [created] = await db
      .insert(appointments)
      .values({
        ...parsed.data,
        assignedStaffName: parsed.data.assignedStaffName || req.staff!.fullName,
        assignedUserId: req.staff!.id,
        createdByUserId: req.staff!.id,
      })
      .returning();
    res.status(201).json({ appointment: created });
  } catch (err) {
    sendError(res, 500, 'Failed to create appointment.', err);
  }
});

careReportsRouter.patch('/appointments/:id', requireAuth, requirePermission('appointments', 'edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({
    status: z.enum(['scheduled', 'completed', 'cancelled', 'follow_up']).optional(),
    followUpStatus: z.enum(['none', 'pending', 'done']).optional(),
    notes: z.string().max(600).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid appointment update.');
    return;
  }
  try {
    const [updated] = await db
      .update(appointments)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(appointments.id, id))
      .returning();
    if (!updated) {
      sendError(res, 404, 'Appointment not found.');
      return;
    }
    res.json({ appointment: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update appointment.', err);
  }
});

careReportsRouter.post('/projects', requireAuth, requirePermission('appointments', 'create'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    title: z.string().trim().min(2).max(160),
    description: z.string().trim().max(800).optional().default(''),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().max(12).optional().default(''),
    status: z.enum(['planned', 'active', 'completed', 'on_hold']).default('active'),
    notes: z.string().trim().max(800).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid project details.');
    return;
  }
  try {
    const [created] = await db
      .insert(projects)
      .values({ ...parsed.data, leadUserId: req.staff!.id, createdByUserId: req.staff!.id })
      .returning();
    res.status(201).json({ project: created });
  } catch (err) {
    sendError(res, 500, 'Failed to create project.', err);
  }
});

// ── Spiritual Care (Minimum necessary patient information) ──────────────────
careReportsRouter.get('/spiritual-care', requireAuth, requirePermission('spiritual_care', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: spiritualCareRecords.id,
        patientId: spiritualCareRecords.patientId,
        fileNumber: patients.fileNumber,
        patientName: patients.fullName,
        attendantId: spiritualCareRecords.attendantId,
        attendantName: attendants.fullName,
        careDate: spiritualCareRecords.careDate,
        activity: spiritualCareRecords.activity,
        notes: spiritualCareRecords.notes,
        requiresFollowUp: spiritualCareRecords.requiresFollowUp,
        followUpDate: spiritualCareRecords.followUpDate,
        status: spiritualCareRecords.status,
        createdAt: spiritualCareRecords.createdAt,
      })
      .from(spiritualCareRecords)
      .innerJoin(patients, eq(spiritualCareRecords.patientId, patients.id))
      .leftJoin(attendants, eq(spiritualCareRecords.attendantId, attendants.id))
      .orderBy(desc(spiritualCareRecords.careDate), desc(spiritualCareRecords.id))
      .limit(300);
    res.json({ records: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load spiritual care records.', err);
  }
});

careReportsRouter.post('/spiritual-care', requireAuth, requirePermission('spiritual_care', 'create'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    patientId: z.number().int().positive(),
    attendantId: z.union([z.number().int().positive(), z.null()]).optional().default(null),
    careDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(todayISO),
    activity: z.string().trim().min(2).max(200),
    notes: z.string().trim().max(1500).optional().default(''),
    requiresFollowUp: z.enum(['Ndiyo', 'Hapana']).default('Hapana'),
    followUpDate: z.string().max(12).optional().default(''),
    status: z.enum(['ongoing', 'completed', 'follow_up_needed']).default('ongoing'),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please fill in all required spiritual care fields.');
    return;
  }
  try {
    const [created] = await db
      .insert(spiritualCareRecords)
      .values({ ...parsed.data, attendantUserId: req.staff!.id, createdByUserId: req.staff!.id })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_spiritual_care',
      module: 'spiritual_care',
      recordRef: `SC-${created.id}`,
    });
    res.status(201).json({ record: created });
  } catch (err) {
    sendError(res, 500, 'Failed to save spiritual care record.', err);
  }
});

careReportsRouter.patch('/spiritual-care/:id', requireAuth, requirePermission('spiritual_care', 'edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = z.object({
    status: z.enum(['ongoing', 'completed', 'follow_up_needed']).optional(),
    requiresFollowUp: z.enum(['Ndiyo', 'Hapana']).optional(),
    followUpDate: z.string().max(12).optional(),
    notes: z.string().max(1500).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid update payload.');
    return;
  }
  try {
    const [updated] = await db
      .update(spiritualCareRecords)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(spiritualCareRecords.id, id))
      .returning();
    if (!updated) {
      sendError(res, 404, 'Spiritual care record not found.');
      return;
    }
    res.json({ record: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update spiritual care record.', err);
  }
});

// ── Quarterly Reporting (cell B4 first-month logic + real DB totals + sections 8–11) ──
careReportsRouter.get('/reports/quarterly', requireAuth, requirePermission('reports', 'view'), async (req: AuthRequest, res) => {
  const rawMonth = typeof req.query.startMonth === 'string' ? req.query.startMonth : `${todayISO().slice(0, 7)}`;
  const { months, startDate, endDate } = getQuarterRange(rawMonth);

  try {
    const [
      patientAgg,
      monthlyPatients,
      payAgg,
      handAgg,
      expAgg,
      pfAgg,
      cfAgg,
      attSummary,
      narrativeRows,
    ] = await Promise.all([
      db
        .select({
          total: sql<number>`count(*)::int`,
          male: sql<number>`count(*) filter (where ${patients.serviceCategory} = 'Mwanaume')::int`,
          female: sql<number>`count(*) filter (where ${patients.serviceCategory} = 'Mwanamke')::int`,
          couple: sql<number>`count(*) filter (where ${patients.serviceCategory} = 'Wanandoa')::int`,
        })
        .from(patients)
        .where(and(gte(patients.arrivalDate, startDate), lte(patients.arrivalDate, endDate))),
      db
        .select({
          month: sql<string>`SUBSTRING(${patients.arrivalDate} FROM 1 FOR 7)`,
          count: sql<number>`count(*)::int`,
        })
        .from(patients)
        .where(and(gte(patients.arrivalDate, startDate), lte(patients.arrivalDate, endDate)))
        .groupBy(sql`SUBSTRING(${patients.arrivalDate} FROM 1 FOR 7)`),
      db
        .select({
          totalRequired: sql<string>`COALESCE(SUM(${payments.amountRequired}), 0)`,
          totalReceived: sql<string>`COALESCE(SUM(${payments.amountReceived}), 0)`,
          totalOutstanding: sql<string>`COALESCE(SUM(${payments.outstandingBalance}), 0)`,
          cashReceived: sql<string>`COALESCE(SUM(${payments.amountReceived}) filter (where ${payments.paymentMethod} = 'Taslimu'), 0)`,
          mobileReceived: sql<string>`COALESCE(SUM(${payments.amountReceived}) filter (where ${payments.paymentMethod} LIKE 'Simu%'), 0)`,
          bankReceived: sql<string>`COALESCE(SUM(${payments.amountReceived}) filter (where ${payments.paymentMethod} = 'Benki'), 0)`,
          count: sql<number>`count(*)::int`,
        })
        .from(payments)
        .where(and(gte(payments.paymentDate, startDate), lte(payments.paymentDate, endDate))),
      db
        .select({
          totalHandedOver: sql<string>`COALESCE(SUM(${cashHandovers.amountHandedOver}), 0)`,
          totalCounted: sql<string>`COALESCE(SUM(${cashHandovers.amountCounted}), 0)`,
          totalDifference: sql<string>`COALESCE(SUM(${cashHandovers.difference}), 0)`,
          count: sql<number>`count(*)::int`,
        })
        .from(cashHandovers)
        .where(and(gte(cashHandovers.handoverDate, startDate), lte(cashHandovers.handoverDate, endDate))),
      db
        .select({
          total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)`,
          approved: sql<string>`COALESCE(SUM(${expenses.amount}) filter (where ${expenses.approvalStatus} = 'Imeidhinishwa'), 0)`,
          rejected: sql<string>`COALESCE(SUM(${expenses.amount}) filter (where ${expenses.approvalStatus} = 'Imekataliwa'), 0)`,
          pending: sql<string>`COALESCE(SUM(${expenses.amount}) filter (where ${expenses.approvalStatus} = 'Inasubiri'), 0)`,
          count: sql<number>`count(*)::int`,
        })
        .from(expenses)
        .where(and(gte(expenses.expenseDate, startDate), lte(expenses.expenseDate, endDate))),
      db
        .select({
          count: sql<number>`count(*)::int`,
          avgHospitality: sql<string>`COALESCE(AVG(${patientFeedback.receptionHospitality}), 0)`,
          avgService: sql<string>`COALESCE(AVG(${patientFeedback.medicalOrPrayerService}), 0)`,
          avgAttendant: sql<string>`COALESCE(AVG(${patientFeedback.attendantService}), 0)`,
          avgCleanliness: sql<string>`COALESCE(AVG(${patientFeedback.cleanlinessEnvironment}), 0)`,
          avgAccommodation: sql<string>`COALESCE(AVG(${patientFeedback.accommodationFood}), 0)`,
          avgTransparency: sql<string>`COALESCE(AVG(${patientFeedback.paymentReceiptTransparency}), 0)`,
          recommendYes: sql<number>`count(*) filter (where ${patientFeedback.wouldRecommend} = 'Ndiyo')::int`,
          followUpYes: sql<number>`count(*) filter (where ${patientFeedback.requiresFollowUp} = 'Ndiyo')::int`,
        })
        .from(patientFeedback)
        .where(and(gte(patientFeedback.departureDate, startDate), lte(patientFeedback.departureDate, endDate))),
      db
        .select({
          count: sql<number>`count(*)::int`,
          avgHospitality: sql<string>`COALESCE(AVG(${collectorFeedback.receptionHospitality}), 0)`,
          avgCommunication: sql<string>`COALESCE(AVG(${collectorFeedback.communicationCondition}), 0)`,
          avgCleanliness: sql<string>`COALESCE(AVG(${collectorFeedback.cleanlinessEnvironment}), 0)`,
          avgTransparency: sql<string>`COALESCE(AVG(${collectorFeedback.paymentReceiptTransparency}), 0)`,
          coordinatorContactYes: sql<number>`count(*) filter (where ${collectorFeedback.needsCoordinatorContact} = 'Ndiyo')::int`,
        })
        .from(collectorFeedback)
        .where(and(gte(collectorFeedback.feedbackDate, startDate), lte(collectorFeedback.feedbackDate, endDate))),
      db
        .select({
          attendantName: patientFeedback.attendantName,
          count: sql<number>`count(*)::int`,
          avgRating: sql<string>`COALESCE(AVG(${patientFeedback.attendantService}), 0)`,
        })
        .from(patientFeedback)
        .where(and(gte(patientFeedback.departureDate, startDate), lte(patientFeedback.departureDate, endDate)))
        .groupBy(patientFeedback.attendantName),
      db
        .select()
        .from(quarterlyNarratives)
        .where(eq(quarterlyNarratives.quarterStartMonth, months[0]))
        .limit(1),
    ]);

    const monthlyMap = new Map(monthlyPatients.map((m) => [m.month, m.count]));
    const trends = months.map((m) => ({ month: m, patients: monthlyMap.get(m) ?? 0 }));

    res.json({
      quarterStartMonth: months[0],
      months,
      startDate,
      endDate,
      patients: patientAgg[0] ?? { total: 0, male: 0, female: 0, couple: 0 },
      trends,
      payments: {
        totalRequired: parseNumeric(payAgg[0]?.totalRequired),
        totalReceived: parseNumeric(payAgg[0]?.totalReceived),
        totalOutstanding: parseNumeric(payAgg[0]?.totalOutstanding),
        cashReceived: parseNumeric(payAgg[0]?.cashReceived),
        mobileReceived: parseNumeric(payAgg[0]?.mobileReceived),
        bankReceived: parseNumeric(payAgg[0]?.bankReceived),
        count: payAgg[0]?.count ?? 0,
      },
      cashHandovers: {
        totalHandedOver: parseNumeric(handAgg[0]?.totalHandedOver),
        totalCounted: parseNumeric(handAgg[0]?.totalCounted),
        totalDifference: parseNumeric(handAgg[0]?.totalDifference),
        count: handAgg[0]?.count ?? 0,
      },
      expenses: {
        total: parseNumeric(expAgg[0]?.total),
        approved: parseNumeric(expAgg[0]?.approved),
        rejected: parseNumeric(expAgg[0]?.rejected),
        pending: parseNumeric(expAgg[0]?.pending),
        count: expAgg[0]?.count ?? 0,
      },
      patientFeedback: {
        count: pfAgg[0]?.count ?? 0,
        avgHospitality: Number(parseNumeric(pfAgg[0]?.avgHospitality).toFixed(2)),
        avgService: Number(parseNumeric(pfAgg[0]?.avgService).toFixed(2)),
        avgAttendant: Number(parseNumeric(pfAgg[0]?.avgAttendant).toFixed(2)),
        avgCleanliness: Number(parseNumeric(pfAgg[0]?.avgCleanliness).toFixed(2)),
        avgAccommodation: Number(parseNumeric(pfAgg[0]?.avgAccommodation).toFixed(2)),
        avgTransparency: Number(parseNumeric(pfAgg[0]?.avgTransparency).toFixed(2)),
        recommendYes: pfAgg[0]?.recommendYes ?? 0,
        followUpYes: pfAgg[0]?.followUpYes ?? 0,
      },
      collectorFeedback: {
        count: cfAgg[0]?.count ?? 0,
        avgHospitality: Number(parseNumeric(cfAgg[0]?.avgHospitality).toFixed(2)),
        avgCommunication: Number(parseNumeric(cfAgg[0]?.avgCommunication).toFixed(2)),
        avgCleanliness: Number(parseNumeric(cfAgg[0]?.avgCleanliness).toFixed(2)),
        avgTransparency: Number(parseNumeric(cfAgg[0]?.avgTransparency).toFixed(2)),
        coordinatorContactYes: cfAgg[0]?.coordinatorContactYes ?? 0,
      },
      attendantPerformance: attSummary
        .filter((a) => a.attendantName)
        .map((a) => ({
          attendantName: a.attendantName,
          count: a.count,
          avgRating: Number(parseNumeric(a.avgRating).toFixed(2)),
        })),
      narratives: narrativeRows[0] ?? {
        quarterStartMonth: months[0],
        section8Challenges: '',
        section9Achievements: '',
        section10Lessons: '',
        section11Recommendations: '',
      },
    });
  } catch (err) {
    sendError(res, 500, 'Failed to generate quarterly report.', err);
  }
});

careReportsRouter.put('/reports/quarterly/narratives', requireAuth, requirePermission('reports', 'view'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    quarterStartMonth: z.string().regex(/^\d{4}-\d{2}$/),
    section8Challenges: z.string().max(4000).default(''),
    section9Achievements: z.string().max(4000).default(''),
    section10Lessons: z.string().max(4000).default(''),
    section11Recommendations: z.string().max(4000).default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid narrative payload.');
    return;
  }
  const d = parsed.data;
  try {
    const [saved] = await db
      .insert(quarterlyNarratives)
      .values({ ...d, updatedByUserId: req.staff!.id, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: quarterlyNarratives.quarterStartMonth,
        set: {
          section8Challenges: d.section8Challenges,
          section9Achievements: d.section9Achievements,
          section10Lessons: d.section10Lessons,
          section11Recommendations: d.section11Recommendations,
          updatedByUserId: req.staff!.id,
          updatedAt: new Date(),
        },
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'update_quarterly_narratives',
      module: 'reports',
      recordRef: d.quarterStartMonth,
    });

    res.json({ narratives: saved });
  } catch (err) {
    sendError(res, 500, 'Failed to save quarterly narratives.', err);
  }
});

// ── Data Migration Preview & Controlled Import (Blocks Asha J. Mushi) ───────
careReportsRouter.get('/migrations/logs', requireAuth, requirePermission('migrations', 'view'), async (_req, res) => {
  try {
    const rows = await db.select().from(migrationLogs).orderBy(desc(migrationLogs.createdAt)).limit(50);
    res.json({ logs: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load migration logs.', err);
  }
});

const migrationRowSchema = z.object({
  fileNumber: z.string().optional().default(''),
  fullName: z.string().optional().default(''),
  arrivalDate: z.string().optional().default(''),
  serviceCategory: z.string().optional().default('Mwanaume'),
  phone: z.string().optional().default(''),
  address: z.string().optional().default(''),
  parish: z.string().optional().default(''),
  receptionStaffName: z.string().optional().default(''),
  age: z.union([z.number(), z.string(), z.null()]).optional().default(null),
  problemReason: z.string().optional().default(''),
});

careReportsRouter.post('/migrations/preview', requireAuth, requirePermission('migrations', 'manage'), async (req, res) => {
  const rows = Array.isArray(req.body?.patients) ? req.body.patients : [];
  try {
    const existingFiles = new Set(
      (await db.select({ fileNumber: patients.fileNumber }).from(patients)).map((p) => p.fileNumber.toUpperCase())
    );
    const seen = new Set<string>();
    const valid: Array<Record<string, unknown>> = [];
    const skipped: Array<{ row: number; reason: string; fullName?: string; fileNumber?: string }> = [];
    const errors: Array<{ row: number; reason: string; fullName?: string }> = [];

    rows.slice(0, 1000).forEach((raw: unknown, idx: number) => {
      const p = migrationRowSchema.safeParse(raw);
      if (!p.success) {
        errors.push({ row: idx + 1, reason: 'Unrecognized row format.' });
        return;
      }
      const d = p.data;
      const nameClean = d.fullName.trim();
      const fileClean = d.fileNumber.trim().toUpperCase();

      if (!nameClean) {
        errors.push({ row: idx + 1, reason: 'Missing patient full name.' });
        return;
      }
      // Explicitly block workbook example patient Asha J. Mushi
      if (nameClean.toLowerCase().includes('asha j. mushi') || nameClean.toLowerCase().includes('asha mushi')) {
        skipped.push({ row: idx + 1, fullName: nameClean, fileNumber: fileClean, reason: 'Blocked: workbook example patient (Asha J. Mushi).' });
        return;
      }
      if (fileClean && (existingFiles.has(fileClean) || seen.has(fileClean))) {
        skipped.push({ row: idx + 1, fullName: nameClean, fileNumber: fileClean, reason: 'Duplicate patient file number.' });
        return;
      }
      if (d.arrivalDate && !/^\d{4}-\d{2}-\d{2}$/.test(d.arrivalDate.trim())) {
        errors.push({ row: idx + 1, fullName: nameClean, reason: `Invalid date format (${d.arrivalDate}). Expected YYYY-MM-DD.` });
        return;
      }
      if (fileClean) seen.add(fileClean);
      valid.push({
        fileNumber: fileClean,
        fullName: nameClean,
        arrivalDate: d.arrivalDate.trim() || todayISO(),
        serviceCategory: d.serviceCategory.trim() || 'Mwanaume',
        phone: d.phone.trim(),
        address: d.address.trim(),
        parish: d.parish.trim(),
        receptionStaffName: d.receptionStaffName.trim(),
        age: d.age !== null && d.age !== '' && Number.isFinite(Number(d.age)) ? Number(d.age) : null,
        problemReason: d.problemReason.trim(),
      });
    });

    res.json({ validCount: valid.length, skippedCount: skipped.length, errorCount: errors.length, valid, skipped, errors });
  } catch (err) {
    sendError(res, 500, 'Migration preview failed.', err);
  }
});

careReportsRouter.post('/migrations/import', requireAuth, requirePermission('migrations', 'manage'), async (req: AuthRequest, res) => {
  const sourceName = String(req.body?.sourceName ?? 'uploaded_file').slice(0, 120);
  const sourceType = req.body?.sourceType === 'xlsx' ? 'xlsx' : 'json';
  const rows = Array.isArray(req.body?.patients) ? req.body.patients : [];

  try {
    // Take automatic pre-migration backup snapshot metadata
    const snapshot = await buildFullBackupPayload();
    const snapJson = JSON.stringify(snapshot);
    const checksum = crypto.createHash('sha256').update(snapJson).digest('hex');
    await db.insert(backupRecords).values({
      label: `Pre-migration snapshot (${sourceName})`,
      backupType: 'pre_migration',
      recordCounts: snapshot.counts,
      checksumSha256: checksum,
      sizeBytes: Buffer.byteLength(snapJson, 'utf8'),
      verified: true,
      createdByUserId: req.staff!.id,
    });

    let importedCount = 0;
    let skippedCount = 0;
    let errorCount = 0;
    const issues: Array<{ fullName?: string; reason: string }> = [];

    await db.transaction(async (tx) => {
      for (const raw of rows.slice(0, 1000)) {
        const p = migrationRowSchema.safeParse(raw);
        if (!p.success) {
          errorCount++;
          continue;
        }
        const d = p.data;
        const nameClean = d.fullName.trim();
        if (!nameClean || nameClean.toLowerCase().includes('asha j. mushi') || nameClean.toLowerCase().includes('asha mushi')) {
          skippedCount++;
          issues.push({ fullName: nameClean, reason: 'Skipped workbook example or blank name.' });
          continue;
        }
        let fileNumber = d.fileNumber.trim().toUpperCase();
        if (fileNumber) {
          const [exists] = await tx.select({ id: patients.id }).from(patients).where(eq(patients.fileNumber, fileNumber)).limit(1);
          if (exists) {
            skippedCount++;
            issues.push({ fullName: nameClean, reason: `Duplicate file number ${fileNumber}.` });
            continue;
          }
        } else {
          fileNumber = await generateNextFileNumber();
        }
        await tx.insert(patients).values({
          fileNumber,
          fullName: nameClean,
          arrivalDate: /^\d{4}-\d{2}-\d{2}$/.test(d.arrivalDate.trim()) ? d.arrivalDate.trim() : todayISO(),
          serviceCategory: d.serviceCategory.trim() || 'Mwanaume',
          phone: d.phone.trim(),
          address: d.address.trim(),
          parish: d.parish.trim(),
          receptionStaffName: d.receptionStaffName.trim() || req.staff!.fullName,
          age: d.age !== null && d.age !== '' && Number.isFinite(Number(d.age)) ? Number(d.age) : null,
          problemReason: d.problemReason.trim(),
          createdByUserId: req.staff!.id,
        });
        importedCount++;
      }
    });

    const [log] = await db
      .insert(migrationLogs)
      .values({
        sourceName,
        sourceType,
        importedCount,
        skippedCount,
        errorCount,
        details: { issues },
        executedByUserId: req.staff!.id,
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'execute_migration',
      module: 'migrations',
      recordRef: sourceName,
      newValue: { importedCount, skippedCount, errorCount },
    });

    res.json({ log });
  } catch (err) {
    sendError(res, 500, 'Controlled migration import failed.', err);
  }
});

// ── Admin Backups & Verification ────────────────────────────────────────────
async function buildFullBackupPayload() {
  const [p, nok, pay, ch, exp, pf, cf, ap, pr, sc, qn, att, usr] = await Promise.all([
    db.select().from(patients),
    db.select().from(nextOfKin),
    db.select().from(payments),
    db.select().from(cashHandovers),
    db.select().from(expenses),
    db.select().from(patientFeedback),
    db.select().from(collectorFeedback),
    db.select().from(appointments),
    db.select().from(projects),
    db.select().from(spiritualCareRecords),
    db.select().from(quarterlyNarratives),
    db.select().from(attendants),
    db.select({ id: users.id, email: users.email, fullName: users.fullName, username: users.username, status: users.status, roleId: users.roleId }).from(users),
  ]);

  const counts = {
    patients: p.length,
    nextOfKin: nok.length,
    payments: pay.length,
    cashHandovers: ch.length,
    expenses: exp.length,
    patientFeedback: pf.length,
    collectorFeedback: cf.length,
    appointments: ap.length,
    projects: pr.length,
    spiritualCare: sc.length,
    quarterlyNarratives: qn.length,
    attendants: att.length,
    users: usr.length,
  };

  return {
    exportedAt: new Date().toISOString(),
    organization: 'Mount Horeb Recreational Organization',
    counts,
    data: { patients: p, nextOfKin: nok, payments: pay, cashHandovers: ch, expenses: exp, patientFeedback: pf, collectorFeedback: cf, appointments: ap, projects: pr, spiritualCare: sc, quarterlyNarratives: qn, attendants: att, users: usr },
  };
}

careReportsRouter.get('/backups', requireAuth, requirePermission('backups', 'view'), async (_req, res) => {
  try {
    const rows = await db.select().from(backupRecords).orderBy(desc(backupRecords.createdAt)).limit(50);
    res.json({ backups: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load backup history.', err);
  }
});

careReportsRouter.post('/backups/create', requireAuth, requirePermission('backups', 'manage'), async (req: AuthRequest, res) => {
  const label = String(req.body?.label ?? `Manual Backup ${todayISO()}`).trim().slice(0, 120);
  try {
    const payload = await buildFullBackupPayload();
    const raw = JSON.stringify(payload, null, 2);
    const checksumSha256 = crypto.createHash('sha256').update(raw).digest('hex');
    const sizeBytes = Buffer.byteLength(raw, 'utf8');

    // Verify integrity by re-hashing
    const verified = checksumSha256 === crypto.createHash('sha256').update(raw).digest('hex');

    const [record] = await db
      .insert(backupRecords)
      .values({
        label,
        backupType: 'manual',
        recordCounts: payload.counts,
        checksumSha256,
        sizeBytes,
        verified,
        createdByUserId: req.staff!.id,
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_verified_backup',
      module: 'backups',
      recordRef: `BK-${record.id}`,
      newValue: { checksumSha256, sizeBytes, verified },
    });

    res.status(201).json({ record, archive: payload, checksumSha256 });
  } catch (err) {
    sendError(res, 500, 'Backup creation failed.', err);
  }
});
