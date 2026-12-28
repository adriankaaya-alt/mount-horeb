import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  attendants,
  dropdownOptions,
  permissions,
  rolePermissions,
  roles,
  systemSettings,
} from './schema.ts';
import {
  DEFAULT_DROPDOWN_OPTIONS,
  DEFAULT_ROLE_GRANTS,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  SEED_ROLES,
  UNRESOLVED_REQUIREMENTS_REGISTER,
} from '../shared/constants.ts';

let seedPromise: Promise<void> | null = null;

async function runSeed() {
  // 1. Seed Roles
  for (const r of SEED_ROLES) {
    await db
      .insert(roles)
      .values(r)
      .onConflictDoNothing({ target: roles.code });
  }

  // 2. Seed Permissions (all module x action pairs)
  for (const mod of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      await db
        .insert(permissions)
        .values({
          module: mod,
          action,
          description: `${action} access on ${mod}`,
        })
        .onConflictDoNothing();
    }
  }

  // 3. Seed default rolePermissions (only if table is completely empty so admin edits persist)
  const existingRolePerms = await db.select({ id: rolePermissions.id }).from(rolePermissions).limit(1);
  if (existingRolePerms.length === 0) {
    const allRoles = await db.select().from(roles);
    const allPerms = await db.select().from(permissions);
    const permLookup = new Map<string, number>();
    for (const p of allPerms) {
      permLookup.set(`${p.module}:${p.action}`, p.id);
    }

    const inserts: Array<{ roleId: number; permissionId: number; allowed: boolean }> = [];
    for (const role of allRoles) {
      const grants = DEFAULT_ROLE_GRANTS[role.code as keyof typeof DEFAULT_ROLE_GRANTS] || {};
      for (const p of allPerms) {
        const modActions = grants[p.module] || [];
        inserts.push({
          roleId: role.id,
          permissionId: p.id,
          allowed: modActions.includes(p.action),
        });
      }
    }
    if (inserts.length > 0) {
      await db.insert(rolePermissions).values(inserts).onConflictDoNothing();
    }
  }

  // 4. Seed 5 Attendant Positions (preserve existing workbook names Mwalimu Stive Dennis & Judith Sulle; do NOT invent 3–5)
  const existingAttendants = await db.select({ id: attendants.id }).from(attendants).limit(1);
  if (existingAttendants.length === 0) {
    await db
      .insert(attendants)
      .values([
        { positionNumber: 1, fullName: 'Mwalimu Stive Dennis', isActive: true, notes: 'Preserved from original workbook' },
        { positionNumber: 2, fullName: 'Judith Sulle', isActive: true, notes: 'Preserved from original workbook' },
        { positionNumber: 3, fullName: '', isActive: false, notes: 'Configurable slot — awaiting official name' },
        { positionNumber: 4, fullName: '', isActive: false, notes: 'Configurable slot — awaiting official name' },
        { positionNumber: 5, fullName: '', isActive: false, notes: 'Configurable slot — awaiting official name' },
      ])
      .onConflictDoNothing({ target: attendants.positionNumber });
  }

  // 5. Seed Default Dropdown Options
  for (const opt of DEFAULT_DROPDOWN_OPTIONS) {
    await db
      .insert(dropdownOptions)
      .values({ ...opt, isActive: true })
      .onConflictDoNothing();
  }

  // 6. Seed Default System Settings (including configurable edit approval authority & unresolved register)
  const defaultSettings = [
    {
      key: 'organization_name',
      value: { en: 'Mount Horeb Recreational Organization', sw: 'Mount Horeb Recreational Organization' },
      description: 'Official organization name displayed across reports and portal.',
    },
    {
      key: 'currency',
      value: 'TSh',
      description: 'Primary operating currency.',
    },
    {
      key: 'session_timeout_minutes',
      value: 15,
      description: 'Inactivity auto-sign-out window in minutes.',
    },
    {
      key: 'patient_edit_approval_authority',
      value: ['administrator'],
      description: 'Roles authorized to approve formal patient-record edit requests.',
    },
    {
      key: 'patient_protected_fields',
      value: ['fullName', 'arrivalDate', 'serviceCategory', 'age', 'maritalStatus'],
      description: 'Patient fields requiring approval workflow when edited by non-admin staff.',
    },
    {
      key: 'unresolved_requirements',
      value: UNRESOLVED_REQUIREMENTS_REGISTER,
      description: 'Open clarification questions from the Master Project Prompt.',
    },
  ];

  for (const s of defaultSettings) {
    await db
      .insert(systemSettings)
      .values(s)
      .onConflictDoNothing({ target: systemSettings.key });
  }

  // Sanity check that administrator role exists
  await db.select({ id: roles.id }).from(roles).where(eq(roles.code, 'administrator')).limit(1);
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}
