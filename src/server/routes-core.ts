import { Router } from 'express';
import { and, asc, desc, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  appointments,
  attendance,
  attendants,
  auditLogs,
  cashHandovers,
  collectorFeedback,
  dropdownOptions,
  expenses,
  patientEditRequests,
  patientFeedback,
  patients,
  payments,
  permissions,
  rolePermissions,
  roles,
  services,
  systemSettings,
  users,
} from '../db/schema.ts';
import {
  hasPerm,
  logAudit,
  requireActive,
  requireAuth,
  requirePermission,
  type AuthRequest,
} from '../middleware/auth.ts';
import { parseNumeric, sendError, todayISO } from './helpers.ts';

export const coreRouter = Router();

// ── Profile & Session ───────────────────────────────────────────────────────
coreRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const s = req.staff!;
  res.json({
    user: {
      id: s.id,
      email: s.email,
      fullName: s.fullName,
      username: s.username,
      status: s.status,
      preferredLang: s.preferredLang,
      roleId: s.roleId,
      roleCode: s.roleCode,
      roleNameEn: s.roleNameEn,
      roleNameSw: s.roleNameSw,
      permissions: Array.from(s.permissions),
    },
  });
});

coreRouter.patch('/me/lang', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ lang: z.enum(['en', 'sw']) }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid language selection.');
    return;
  }
  try {
    await db
      .update(users)
      .set({ preferredLang: parsed.data.lang, updatedAt: new Date() })
      .where(eq(users.id, req.staff!.id));
    res.json({ preferredLang: parsed.data.lang });
  } catch (err) {
    sendError(res, 500, 'Could not save language preference.', err);
  }
});

// ── Reference Data (dropdowns, attendants, services) for active staff ───────
coreRouter.get('/reference', requireAuth, requireActive, async (_req: AuthRequest, res) => {
  try {
    const [opts, attList, svcList, roleList] = await Promise.all([
      db.select().from(dropdownOptions).where(eq(dropdownOptions.isActive, true)).orderBy(asc(dropdownOptions.groupKey), asc(dropdownOptions.sortOrder)),
      db.select().from(attendants).orderBy(asc(attendants.positionNumber)),
      db.select().from(services).where(eq(services.isActive, true)).orderBy(asc(services.name)),
      db.select({
        id: roles.id,
        code: roles.code,
        nameEn: roles.nameEn,
        nameSw: roles.nameSw,
        descriptionEn: roles.descriptionEn,
        descriptionSw: roles.descriptionSw,
      }).from(roles).orderBy(asc(roles.id)),
    ]);

    const grouped: Record<string, typeof opts> = {};
    for (const o of opts) {
      if (!grouped[o.groupKey]) grouped[o.groupKey] = [];
      grouped[o.groupKey].push(o);
    }

    res.json({
      dropdowns: grouped,
      attendants: attList,
      services: svcList,
      roles: roleList,
    });
  } catch (err) {
    sendError(res, 500, 'Failed to load reference configuration.', err);
  }
});

// ── Role-Sensitive Dashboard ────────────────────────────────────────────────
coreRouter.get('/dashboard', requireAuth, requirePermission('dashboard', 'view'), async (req: AuthRequest, res) => {
  const s = req.staff!;
  // Explicit hard guard: Spiritual Attendant must NEVER access the general dashboard
  if (s.roleCode === 'spiritual_attendant') {
    sendError(res, 403, 'Spiritual attendants do not use the general dashboard.');
    return;
  }

  try {
    const today = todayISO();
    const monthStart = `${today.slice(0, 7)}-01`;
    const isAdmin = s.roleCode === 'administrator';
    const canPatients = isAdmin || hasPerm(s, 'patients', 'view');
    const canPayments = isAdmin || hasPerm(s, 'payments', 'view');
    const canHandovers = isAdmin || hasPerm(s, 'cash_handovers', 'view');
    const canExpenses = isAdmin || hasPerm(s, 'expenses', 'view');
    const canFeedback = isAdmin || hasPerm(s, 'patient_feedback', 'view');
    const canCollectorFb = isAdmin || hasPerm(s, 'collector_feedback', 'view');
    const canAppointments = isAdmin || hasPerm(s, 'appointments', 'view');
    const canAudit = isAdmin;

    const payload: Record<string, unknown> = {
      roleCode: s.roleCode,
    };

    if (canPatients && s.roleCode !== 'coordinator') {
      const [totals] = await db
        .select({
          totalPatients: sql<number>`count(*)::int`,
          activePatients: sql<number>`count(*) filter (where ${patients.status} = 'active')::int`,
          newThisMonth: sql<number>`count(*) filter (where ${patients.arrivalDate} >= ${monthStart})::int`,
        })
        .from(patients);
      payload.patients = totals;
    }

    if (canPayments) {
      const [payTotals] = await db
        .select({
          totalRequired: sql<string>`COALESCE(SUM(${payments.amountRequired}), 0)`,
          totalReceived: sql<string>`COALESCE(SUM(${payments.amountReceived}), 0)`,
          totalOutstanding: sql<string>`COALESCE(SUM(${payments.outstandingBalance}), 0)`,
          paymentCount: sql<number>`count(*)::int`,
        })
        .from(payments);
      payload.payments = {
        totalRequired: parseNumeric(payTotals?.totalRequired),
        totalReceived: parseNumeric(payTotals?.totalReceived),
        totalOutstanding: parseNumeric(payTotals?.totalOutstanding),
        paymentCount: payTotals?.paymentCount ?? 0,
      };
    }

    if (canHandovers) {
      const [handTotals] = await db
        .select({
          totalHandedOver: sql<string>`COALESCE(SUM(${cashHandovers.amountHandedOver}), 0)`,
          totalCounted: sql<string>`COALESCE(SUM(${cashHandovers.amountCounted}), 0)`,
          totalDifference: sql<string>`COALESCE(SUM(${cashHandovers.difference}), 0)`,
          pendingCount: sql<number>`count(*) filter (where ${cashHandovers.status} = 'pending')::int`,
          discrepancyCount: sql<number>`count(*) filter (where ${cashHandovers.status} = 'discrepancy')::int`,
        })
        .from(cashHandovers);
      payload.cashHandovers = {
        totalHandedOver: parseNumeric(handTotals?.totalHandedOver),
        totalCounted: parseNumeric(handTotals?.totalCounted),
        totalDifference: parseNumeric(handTotals?.totalDifference),
        pendingCount: handTotals?.pendingCount ?? 0,
        discrepancyCount: handTotals?.discrepancyCount ?? 0,
      };
    }

    if (canExpenses) {
      const [expTotals] = await db
        .select({
          totalAmount: sql<string>`COALESCE(SUM(${expenses.amount}), 0)`,
          approvedAmount: sql<string>`COALESCE(SUM(${expenses.amount}) filter (where ${expenses.approvalStatus} = 'Imeidhinishwa'), 0)`,
          rejectedAmount: sql<string>`COALESCE(SUM(${expenses.amount}) filter (where ${expenses.approvalStatus} = 'Imekataliwa'), 0)`,
          pendingAmount: sql<string>`COALESCE(SUM(${expenses.amount}) filter (where ${expenses.approvalStatus} = 'Inasubiri'), 0)`,
          approvedCount: sql<number>`count(*) filter (where ${expenses.approvalStatus} = 'Imeidhinishwa')::int`,
          rejectedCount: sql<number>`count(*) filter (where ${expenses.approvalStatus} = 'Imekataliwa')::int`,
          pendingCount: sql<number>`count(*) filter (where ${expenses.approvalStatus} = 'Inasubiri')::int`,
        })
        .from(expenses);
      payload.expenses = {
        totalAmount: parseNumeric(expTotals?.totalAmount),
        approvedAmount: parseNumeric(expTotals?.approvedAmount),
        rejectedAmount: parseNumeric(expTotals?.rejectedAmount),
        pendingAmount: parseNumeric(expTotals?.pendingAmount),
        approvedCount: expTotals?.approvedCount ?? 0,
        rejectedCount: expTotals?.rejectedCount ?? 0,
        pendingCount: expTotals?.pendingCount ?? 0,
      };
    }

    if (canFeedback) {
      const [fbTotals] = await db
        .select({
          totalCount: sql<number>`count(*)::int`,
          avgHospitality: sql<string>`COALESCE(AVG(${patientFeedback.receptionHospitality}), 0)`,
          avgService: sql<string>`COALESCE(AVG(${patientFeedback.medicalOrPrayerService}), 0)`,
          avgAttendant: sql<string>`COALESCE(AVG(${patientFeedback.attendantService}), 0)`,
          avgCleanliness: sql<string>`COALESCE(AVG(${patientFeedback.cleanlinessEnvironment}), 0)`,
          followUpCount: sql<number>`count(*) filter (where ${patientFeedback.requiresFollowUp} = 'Ndiyo')::int`,
        })
        .from(patientFeedback);
      payload.patientFeedback = {
        totalCount: fbTotals?.totalCount ?? 0,
        avgHospitality: Number(parseNumeric(fbTotals?.avgHospitality).toFixed(2)),
        avgService: Number(parseNumeric(fbTotals?.avgService).toFixed(2)),
        avgAttendant: Number(parseNumeric(fbTotals?.avgAttendant).toFixed(2)),
        avgCleanliness: Number(parseNumeric(fbTotals?.avgCleanliness).toFixed(2)),
        followUpCount: fbTotals?.followUpCount ?? 0,
      };
    }

    if (canCollectorFb) {
      const [cfTotals] = await db
        .select({
          totalCount: sql<number>`count(*)::int`,
          coordinatorContactCount: sql<number>`count(*) filter (where ${collectorFeedback.needsCoordinatorContact} = 'Ndiyo')::int`,
        })
        .from(collectorFeedback);
      payload.collectorFeedback = cfTotals;
    }

    if (canAppointments) {
      const upcoming = await db
        .select({
          id: appointments.id,
          title: appointments.title,
          appointmentDate: appointments.appointmentDate,
          appointmentTime: appointments.appointmentTime,
          assignedStaffName: appointments.assignedStaffName,
          status: appointments.status,
        })
        .from(appointments)
        .where(and(gte(appointments.appointmentDate, today), eq(appointments.status, 'scheduled')))
        .orderBy(asc(appointments.appointmentDate), asc(appointments.appointmentTime))
        .limit(5);
      payload.upcomingAppointments = upcoming;
    }

    if (isAdmin) {
      const [pendingUsers] = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.status, 'pending'));
      const [pendingEdits] = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(patientEditRequests)
        .where(eq(patientEditRequests.status, 'pending'));
      payload.alerts = {
        pendingStaffAccounts: pendingUsers?.cnt ?? 0,
        pendingPatientEdits: pendingEdits?.cnt ?? 0,
      };
    }

    if (canAudit) {
      const recent = await db
        .select({
          id: auditLogs.id,
          userName: auditLogs.userName,
          userRole: auditLogs.userRole,
          action: auditLogs.action,
          module: auditLogs.module,
          recordRef: auditLogs.recordRef,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(8);
      payload.recentActivity = recent;
    }

    res.json(payload);
  } catch (err) {
    sendError(res, 500, 'Failed to load dashboard summary.', err);
  }
});

// ── Attendants (5 configurable positions) ───────────────────────────────────
coreRouter.get('/attendants', requireAuth, requireActive, async (_req, res) => {
  try {
    const list = await db.select().from(attendants).orderBy(asc(attendants.positionNumber));
    res.json({ attendants: list });
  } catch (err) {
    sendError(res, 500, 'Failed to load attendants.', err);
  }
});

coreRouter.put('/attendants/:position', requireAuth, requirePermission('attendants', 'manage'), async (req: AuthRequest, res) => {
  const pos = Number(req.params.position);
  if (!Number.isInteger(pos) || pos < 1 || pos > 20) {
    sendError(res, 400, 'Invalid attendant position number.');
    return;
  }
  const parsed = z.object({
    fullName: z.string().trim().max(120),
    isActive: z.boolean(),
    notes: z.string().trim().max(300).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid attendant details.');
    return;
  }
  try {
    const [existing] = await db.select().from(attendants).where(eq(attendants.positionNumber, pos)).limit(1);
    const [saved] = await db
      .insert(attendants)
      .values({
        positionNumber: pos,
        fullName: parsed.data.fullName,
        isActive: parsed.data.fullName ? parsed.data.isActive : false,
        notes: parsed.data.notes,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: attendants.positionNumber,
        set: {
          fullName: parsed.data.fullName,
          isActive: parsed.data.fullName ? parsed.data.isActive : false,
          notes: parsed.data.notes,
          updatedAt: new Date(),
        },
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'update_attendant',
      module: 'attendants',
      recordRef: `Position ${pos}`,
      previousValue: existing ?? null,
      newValue: saved,
    });

    res.json({ attendant: saved });
  } catch (err) {
    sendError(res, 500, 'Failed to update attendant.', err);
  }
});

// ── Staff Management (Admin only) ───────────────────────────────────────────
coreRouter.get('/staff', requireAuth, requirePermission('staff', 'view'), async (_req, res) => {
  try {
    const list = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        username: users.username,
        status: users.status,
        roleId: users.roleId,
        roleCode: roles.code,
        roleNameEn: roles.nameEn,
        roleNameSw: roles.nameSw,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .leftJoin(roles, eq(users.roleId, roles.id))
      .orderBy(asc(users.createdAt));
    res.json({ staff: list });
  } catch (err) {
    sendError(res, 500, 'Failed to load staff list.', err);
  }
});

coreRouter.post('/staff', requireAuth, requirePermission('staff', 'create'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    email: z.string().trim().email(),
    fullName: z.string().trim().min(2).max(120),
    username: z.string().trim().min(2).max(60),
    roleId: z.number().int().positive(),
    status: z.enum(['active', 'suspended', 'pending']).default('active'),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Please provide valid staff account details.');
    return;
  }
  try {
    const [roleRow] = await db.select().from(roles).where(eq(roles.id, parsed.data.roleId)).limit(1);
    if (!roleRow) {
      sendError(res, 400, 'Selected role does not exist.');
      return;
    }
    const [created] = await db
      .insert(users)
      .values({
        email: parsed.data.email.toLowerCase(),
        fullName: parsed.data.fullName,
        username: parsed.data.username.toLowerCase(),
        roleId: parsed.data.roleId,
        status: parsed.data.status,
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_staff_account',
      module: 'staff',
      recordRef: created.email,
      newValue: { email: created.email, role: roleRow.code, status: created.status },
    });

    res.status(201).json({ staff: created });
  } catch (err) {
    sendError(res, 409, 'A staff account with that email or username already exists.', err);
  }
});

coreRouter.patch('/staff/:id', requireAuth, requirePermission('staff', 'edit'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    sendError(res, 400, 'Invalid staff ID.');
    return;
  }
  const parsed = z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    roleId: z.number().int().positive().optional(),
    status: z.enum(['active', 'suspended', 'pending']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid staff update payload.');
    return;
  }
  // Prevent self-suspension or changing own role
  if (id === req.staff!.id && (parsed.data.status === 'suspended' || (parsed.data.roleId && parsed.data.roleId !== req.staff!.roleId))) {
    sendError(res, 400, 'You cannot suspend yourself or change your own role.');
    return;
  }
  try {
    const [existing] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing) {
      sendError(res, 404, 'Staff member not found.');
      return;
    }
    const [updated] = await db
      .update(users)
      .set({
        fullName: parsed.data.fullName ?? existing.fullName,
        roleId: parsed.data.roleId ?? existing.roleId,
        status: parsed.data.status ?? existing.status,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'update_staff_account',
      module: 'staff',
      recordRef: existing.email,
      previousValue: { fullName: existing.fullName, roleId: existing.roleId, status: existing.status },
      newValue: { fullName: updated.fullName, roleId: updated.roleId, status: updated.status },
    });

    res.json({ staff: updated });
  } catch (err) {
    sendError(res, 500, 'Failed to update staff account.', err);
  }
});

// ── Attendance ──────────────────────────────────────────────────────────────
coreRouter.get('/attendance', requireAuth, requirePermission('attendance', 'view'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: attendance.id,
        userId: attendance.userId,
        staffName: users.fullName,
        attendanceDate: attendance.attendanceDate,
        checkInTime: attendance.checkInTime,
        checkOutTime: attendance.checkOutTime,
        status: attendance.status,
        notes: attendance.notes,
      })
      .from(attendance)
      .innerJoin(users, eq(attendance.userId, users.id))
      .orderBy(desc(attendance.attendanceDate), asc(users.fullName))
      .limit(200);
    res.json({ attendance: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load attendance.', err);
  }
});

coreRouter.post('/attendance', requireAuth, requirePermission('attendance', 'create'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    userId: z.number().int().positive(),
    attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    checkInTime: z.string().max(10).optional().default(''),
    checkOutTime: z.string().max(10).optional().default(''),
    status: z.enum(['present', 'absent', 'late', 'leave']),
    notes: z.string().max(300).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid attendance entry.');
    return;
  }
  try {
    const [saved] = await db
      .insert(attendance)
      .values({ ...parsed.data, recordedByUserId: req.staff!.id })
      .onConflictDoUpdate({
        target: [attendance.userId, attendance.attendanceDate],
        set: {
          checkInTime: parsed.data.checkInTime,
          checkOutTime: parsed.data.checkOutTime,
          status: parsed.data.status,
          notes: parsed.data.notes,
          recordedByUserId: req.staff!.id,
        },
      })
      .returning();
    res.status(201).json({ entry: saved });
  } catch (err) {
    sendError(res, 500, 'Failed to save attendance.', err);
  }
});

// ── Role Permission Matrix (Admin Manage) ───────────────────────────────────
coreRouter.get('/permissions-matrix', requireAuth, requirePermission('settings', 'view'), async (_req, res) => {
  try {
    const [roleRows, permRows, rpRows] = await Promise.all([
      db.select().from(roles).orderBy(asc(roles.id)),
      db.select().from(permissions).orderBy(asc(permissions.module), asc(permissions.action)),
      db.select().from(rolePermissions),
    ]);
    res.json({ roles: roleRows, permissions: permRows, rolePermissions: rpRows });
  } catch (err) {
    sendError(res, 500, 'Failed to load permission matrix.', err);
  }
});

coreRouter.put('/permissions-matrix', requireAuth, requirePermission('settings', 'manage'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    roleId: z.number().int().positive(),
    permissionId: z.number().int().positive(),
    allowed: z.boolean(),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid permission toggle payload.');
    return;
  }
  try {
    const [targetRole] = await db.select().from(roles).where(eq(roles.id, parsed.data.roleId)).limit(1);
    const [targetPerm] = await db.select().from(permissions).where(eq(permissions.id, parsed.data.permissionId)).limit(1);
    if (!targetRole || !targetPerm) {
      sendError(res, 404, 'Role or permission not found.');
      return;
    }
    // Protect Administrator from locking itself out of settings
    if (targetRole.code === 'administrator' && targetPerm.module === 'settings' && !parsed.data.allowed) {
      sendError(res, 400, 'Administrator settings permission cannot be revoked.');
      return;
    }
    // Protect self-escalation check: only administrator role can change matrix (already enforced by settings:manage)
    const [saved] = await db
      .insert(rolePermissions)
      .values({
        roleId: parsed.data.roleId,
        permissionId: parsed.data.permissionId,
        allowed: parsed.data.allowed,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [rolePermissions.roleId, rolePermissions.permissionId],
        set: { allowed: parsed.data.allowed, updatedAt: new Date() },
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'update_role_permission',
      module: 'settings',
      recordRef: `${targetRole.code}:${targetPerm.module}:${targetPerm.action}`,
      newValue: { allowed: parsed.data.allowed },
    });

    res.json({ entry: saved });
  } catch (err) {
    sendError(res, 500, 'Failed to update permission.', err);
  }
});

// ── Services & Dropdown Configuration ───────────────────────────────────────
coreRouter.post('/services', requireAuth, requirePermission('settings', 'manage'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(300).optional().default(''),
    defaultAmount: z.number().min(0).optional().default(0),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid service details.');
    return;
  }
  try {
    const [created] = await db
      .insert(services)
      .values({
        name: parsed.data.name,
        description: parsed.data.description,
        defaultAmount: String(parsed.data.defaultAmount),
        isActive: true,
      })
      .returning();
    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_service',
      module: 'settings',
      recordRef: created.name,
      newValue: created,
    });
    res.status(201).json({ service: created });
  } catch (err) {
    sendError(res, 409, 'Service with that name already exists.', err);
  }
});

coreRouter.delete('/services/:id', requireAuth, requirePermission('settings', 'manage'), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  try {
    await db.update(services).set({ isActive: false }).where(eq(services.id, id));
    res.json({ ok: true });
  } catch (err) {
    sendError(res, 500, 'Failed to deactivate service.', err);
  }
});

coreRouter.post('/dropdowns', requireAuth, requirePermission('settings', 'manage'), async (req: AuthRequest, res) => {
  const parsed = z.object({
    groupKey: z.enum(['service_category', 'marital_status', 'referral_source', 'payment_method', 'expense_category', 'yes_no']),
    value: z.string().trim().min(1).max(100),
    labelEn: z.string().trim().min(1).max(120),
    labelSw: z.string().trim().min(1).max(120),
  }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid dropdown option.');
    return;
  }
  try {
    const [created] = await db
      .insert(dropdownOptions)
      .values({ ...parsed.data, sortOrder: 99, isActive: true })
      .returning();
    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'create_dropdown_option',
      module: 'settings',
      recordRef: `${parsed.data.groupKey}:${parsed.data.value}`,
      newValue: created,
    });
    res.status(201).json({ option: created });
  } catch (err) {
    sendError(res, 409, 'That option already exists in this list.', err);
  }
});

// ── System Settings & Unresolved Requirements Register ──────────────────────
coreRouter.get('/settings', requireAuth, requirePermission('settings', 'view'), async (_req, res) => {
  try {
    const rows = await db.select().from(systemSettings).orderBy(asc(systemSettings.key));
    res.json({ settings: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load settings.', err);
  }
});

coreRouter.put('/settings/:key', requireAuth, requirePermission('settings', 'manage'), async (req: AuthRequest, res) => {
  const key = String(req.params.key);
  if (!/^[a-z0-9_]{2,64}$/.test(key)) {
    sendError(res, 400, 'Invalid setting key.');
    return;
  }
  try {
    const [existing] = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
    const [saved] = await db
      .insert(systemSettings)
      .values({
        key,
        value: req.body?.value ?? null,
        description: existing?.description ?? String(req.body?.description ?? ''),
        updatedByUserId: req.staff!.id,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: {
          value: req.body?.value ?? null,
          updatedByUserId: req.staff!.id,
          updatedAt: new Date(),
        },
      })
      .returning();

    await logAudit({
      userId: req.staff!.id,
      userName: req.staff!.fullName,
      userRole: req.staff!.roleCode ?? '',
      action: 'update_setting',
      module: 'settings',
      recordRef: key,
      previousValue: existing?.value ?? null,
      newValue: saved.value,
    });
    res.json({ setting: saved });
  } catch (err) {
    sendError(res, 500, 'Failed to update setting.', err);
  }
});

// ── Audit Logs (Immutable, role-scoped) ─────────────────────────────────────
coreRouter.get('/audit-logs', requireAuth, requirePermission('audit_logs', 'view'), async (req: AuthRequest, res) => {
  try {
    const isAdmin = req.staff!.roleCode === 'administrator';
    const moduleFilter = typeof req.query.module === 'string' && req.query.module !== 'all' ? req.query.module : null;

    let rows;
    if (!isAdmin) {
      // Accountant can only view financial audit entries
      rows = await db
        .select()
        .from(auditLogs)
        .where(sql`${auditLogs.module} IN ('payments', 'cash_handovers', 'expenses')`)
        .orderBy(desc(auditLogs.createdAt))
        .limit(200);
    } else if (moduleFilter) {
      rows = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.module, moduleFilter))
        .orderBy(desc(auditLogs.createdAt))
        .limit(300);
    } else {
      rows = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(300);
    }
    res.json({ logs: rows });
  } catch (err) {
    sendError(res, 500, 'Failed to load audit logs.', err);
  }
});
