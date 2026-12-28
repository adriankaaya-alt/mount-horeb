import type { Request, Response, NextFunction } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import {
  auditLogs,
  permissions,
  rolePermissions,
  roles,
  users,
} from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import type { PermissionAction, PermissionModule } from '../shared/constants.ts';

export interface AuthenticatedStaff {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  username: string;
  status: string;
  preferredLang: string;
  roleId: number | null;
  roleCode: string | null;
  roleNameEn: string | null;
  roleNameSw: string | null;
  permissions: Set<string>;
}

export interface AuthRequest extends Request {
  staff?: AuthenticatedStaff;
  firebaseUid?: string;
  firebaseEmail?: string;
}

export async function logAudit(params: {
  userId?: number | null;
  userName?: string;
  userRole?: string;
  action: string;
  module: string;
  recordRef?: string;
  previousValue?: unknown;
  newValue?: unknown;
  decision?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      userId: params.userId ?? null,
      userName: params.userName ?? 'System',
      userRole: params.userRole ?? 'system',
      action: params.action,
      module: params.module,
      recordRef: params.recordRef ?? '',
      previousValue: params.previousValue ?? null,
      newValue: params.newValue ?? null,
      decision: params.decision ?? '',
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

async function loadPermissionsForRole(roleId: number | null): Promise<Set<string>> {
  if (!roleId) return new Set();
  const rows = await db
    .select({
      module: permissions.module,
      action: permissions.action,
      allowed: rolePermissions.allowed,
    })
    .from(rolePermissions)
    .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.allowed, true)));
  return new Set(rows.map((r) => `${r.module}:${r.action}`));
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const uid = decoded.uid;
    const email = (decoded.email ?? '').toLowerCase().trim();
    const displayName = (decoded.name ?? email.split('@')[0] ?? 'Staff Member').trim();

    if (!email) {
      res.status(401).json({ error: 'Unauthorized: Verified email is required.' });
      return;
    }

    req.firebaseUid = uid;
    req.firebaseEmail = email;

    await ensureSeeded();

    // Sync user inside DB safely
    let [existingUser] = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (!existingUser) {
      // Check if pre-registered by email
      const [byEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      if (byEmail) {
        const [updated] = await db
          .update(users)
          .set({ uid, lastLoginAt: new Date(), updatedAt: new Date() })
          .where(eq(users.id, byEmail.id))
          .returning();
        existingUser = updated;
      } else {
        // Check if zero active administrators exist OR email matches INITIAL_ADMIN_EMAIL
        const initialAdminEmail = (process.env['INITIAL_ADMIN_EMAIL'] ?? '').toLowerCase().trim();
        const [adminRole] = await db
          .select()
          .from(roles)
          .where(eq(roles.code, 'administrator'))
          .limit(1);

        let isInitialAdmin = false;
        if (adminRole) {
          if (initialAdminEmail && email === initialAdminEmail) {
            isInitialAdmin = true;
          } else {
            const countRes = await db
              .select({ cnt: sql<number>`count(*)::int` })
              .from(users)
              .where(and(eq(users.roleId, adminRole.id), eq(users.status, 'active')));
            if ((countRes[0]?.cnt ?? 0) === 0) {
              isInitialAdmin = true;
            }
          }
        }

        const baseUsername = email.split('@')[0].replace(/[^a-z0-9._-]/gi, '').toLowerCase() || 'user';
        const usernameCandidate = `${baseUsername}-${uid.slice(0, 5).toLowerCase()}`;

        const [inserted] = await db
          .insert(users)
          .values({
            uid,
            email,
            fullName: displayName,
            username: usernameCandidate,
            roleId: isInitialAdmin && adminRole ? adminRole.id : null,
            status: isInitialAdmin ? 'active' : 'pending',
            preferredLang: 'en',
            lastLoginAt: new Date(),
          })
          .onConflictDoNothing()
          .returning();

        if (inserted) {
          existingUser = inserted;
          await logAudit({
            userId: inserted.id,
            userName: inserted.fullName,
            userRole: isInitialAdmin ? 'administrator' : 'pending',
            action: isInitialAdmin ? 'initial_admin_claim' : 'new_account_pending_approval',
            module: 'auth',
            recordRef: email,
          });
        } else {
          // Concurrent insert race fallback
          const [refetched] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          existingUser = refetched;
        }
      }
    }

    if (!existingUser) {
      res.status(500).json({ error: 'Unable to load user profile.' });
      return;
    }

    let roleInfo: typeof roles.$inferSelect | null = null;
    if (existingUser.roleId) {
      const [r] = await db.select().from(roles).where(eq(roles.id, existingUser.roleId)).limit(1);
      roleInfo = r ?? null;
    }

    const permSet =
      existingUser.status === 'active'
        ? await loadPermissionsForRole(existingUser.roleId)
        : new Set<string>();

    req.staff = {
      id: existingUser.id,
      uid: existingUser.uid,
      email: existingUser.email,
      fullName: existingUser.fullName,
      username: existingUser.username,
      status: existingUser.status,
      preferredLang: existingUser.preferredLang,
      roleId: existingUser.roleId,
      roleCode: roleInfo?.code ?? null,
      roleNameEn: roleInfo?.nameEn ?? null,
      roleNameSw: roleInfo?.nameSw ?? null,
      permissions: permSet,
    };

    next();
  } catch (err) {
    console.error('Authentication error:', err);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired token.' });
  }
};

export const requireActive = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.staff) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }
  if (req.staff.status === 'suspended') {
    res.status(403).json({ error: 'Account suspended. Please contact the Administrator.' });
    return;
  }
  if (req.staff.status !== 'active' || !req.staff.roleCode) {
    res.status(403).json({ error: 'Account pending Administrator approval and role assignment.' });
    return;
  }
  next();
};

export const requirePermission = (module: PermissionModule, action: PermissionAction) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.staff) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }
    if (req.staff.status !== 'active' || !req.staff.roleCode) {
      res.status(403).json({ error: 'Account is not active or has no assigned role.' });
      return;
    }
    const permKey = `${module}:${action}`;
    if (!req.staff.permissions.has(permKey)) {
      res.status(403).json({
        error: `Forbidden: Your role (${req.staff.roleNameEn ?? req.staff.roleCode}) does not have '${action}' permission on '${module}'.`,
      });
      return;
    }
    next();
  };
};

export function hasPerm(staff: AuthenticatedStaff, module: PermissionModule, action: PermissionAction): boolean {
  return staff.status === 'active' && staff.permissions.has(`${module}:${action}`);
}
