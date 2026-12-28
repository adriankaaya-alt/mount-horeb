import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ── Roles & RBAC Matrix ─────────────────────────────────────────────────────
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(), // administrator, accountant, reception, coordinator, catechist, caretaker, spiritual_attendant
  nameEn: text('name_en').notNull(),
  nameSw: text('name_sw').notNull(),
  descriptionEn: text('description_en').notNull().default(''),
  descriptionSw: text('description_sw').notNull().default(''),
  isSystem: boolean('is_system').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const permissions = pgTable('permissions', {
  id: serial('id').primaryKey(),
  module: text('module').notNull(),
  action: text('action').notNull(), // view, create, edit, delete, approve, reject, export, print, manage
  description: text('description').notNull().default(''),
}, (t) => [
  uniqueIndex('permissions_module_action_uidx').on(t.module, t.action),
]);

export const rolePermissions = pgTable('role_permissions', {
  id: serial('id').primaryKey(),
  roleId: integer('role_id').references(() => roles.id, { onDelete: 'cascade' }).notNull(),
  permissionId: integer('permission_id').references(() => permissions.id, { onDelete: 'cascade' }).notNull(),
  allowed: boolean('allowed').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('role_permissions_role_perm_uidx').on(t.roleId, t.permissionId),
]);

// ── Users & Staff ───────────────────────────────────────────────────────────
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Firebase Auth UID (null until pre-created staff signs in)
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  username: text('username').notNull().unique(),
  roleId: integer('role_id').references(() => roles.id),
  status: text('status').notNull().default('pending'), // active, suspended, pending
  preferredLang: text('preferred_lang').notNull().default('en'), // en, sw
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const attendance = pgTable('attendance', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  attendanceDate: text('attendance_date').notNull(), // YYYY-MM-DD
  checkInTime: text('check_in_time').notNull().default(''),
  checkOutTime: text('check_out_time').notNull().default(''),
  status: text('status').notNull().default('present'), // present, absent, late, leave
  notes: text('notes').notNull().default(''),
  recordedByUserId: integer('recorded_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('attendance_user_date_uidx').on(t.userId, t.attendanceDate),
]);

// ── Attendants (5 configurable positions) ───────────────────────────────────
export const attendants = pgTable('attendants', {
  id: serial('id').primaryKey(),
  positionNumber: integer('position_number').notNull().unique(), // 1..5+
  fullName: text('full_name').notNull().default(''),
  userId: integer('user_id').references(() => users.id),
  isActive: boolean('is_active').notNull().default(false),
  notes: text('notes').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ── Configurable Services & Dropdown Lists ──────────────────────────────────
export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull().default(''),
  defaultAmount: numeric('default_amount', { precision: 14, scale: 2 }).notNull().default('0'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const dropdownOptions = pgTable('dropdown_options', {
  id: serial('id').primaryKey(),
  groupKey: text('group_key').notNull(), // service_category, marital_status, referral_source, payment_method, expense_category, yes_no
  value: text('value').notNull(),
  labelEn: text('label_en').notNull(),
  labelSw: text('label_sw').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('dropdown_group_value_uidx').on(t.groupKey, t.value),
]);

// ── Patients & Next of Kin ──────────────────────────────────────────────────
export const patients = pgTable('patients', {
  id: serial('id').primaryKey(),
  fileNumber: text('file_number').notNull().unique(), // MH-0001 ...
  arrivalDate: text('arrival_date').notNull(), // YYYY-MM-DD
  arrivalTime: text('arrival_time').notNull().default(''),
  fullName: text('full_name').notNull(),
  age: integer('age'),
  serviceCategory: text('service_category').notNull(), // Mwanaume, Mwanamke, Wanandoa
  maritalStatus: text('marital_status').notNull().default(''),
  phone: text('phone').notNull().default(''),
  address: text('address').notNull().default(''),
  parish: text('parish').notNull().default(''),
  problemReason: text('problem_reason').notNull().default(''),
  referredBy: text('referred_by').notNull().default(''),
  referralSource: text('referral_source').notNull().default(''),
  otherReferralDetails: text('other_referral_details').notNull().default(''),
  spouseName: text('spouse_name').notNull().default(''),
  spouseAge: integer('spouse_age'),
  spousePhone: text('spouse_phone').notNull().default(''),
  spouseProblemReason: text('spouse_problem_reason').notNull().default(''),
  receptionStaffName: text('reception_staff_name').notNull().default(''),
  receptionUserId: integer('reception_user_id').references(() => users.id),
  assignedAttendantId: integer('assigned_attendant_id').references(() => attendants.id),
  status: text('status').notNull().default('active'), // active, discharged, archived
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('patients_arrival_date_idx').on(t.arrivalDate),
  index('patients_full_name_idx').on(t.fullName),
]);

export const patientEditRequests = pgTable('patient_edit_requests', {
  id: serial('id').primaryKey(),
  patientId: integer('patient_id').references(() => patients.id, { onDelete: 'cascade' }).notNull(),
  requestedByUserId: integer('requested_by_user_id').references(() => users.id).notNull(),
  previousValues: jsonb('previous_values').notNull(),
  proposedValues: jsonb('proposed_values').notNull(),
  reason: text('reason').notNull().default(''),
  status: text('status').notNull().default('pending'), // pending, approved, rejected
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
  reviewNote: text('review_note').notNull().default(''),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nextOfKin = pgTable('next_of_kin', {
  id: serial('id').primaryKey(),
  patientId: integer('patient_id').references(() => patients.id, { onDelete: 'cascade' }).notNull().unique(),
  nok1Name: text('nok1_name').notNull().default(''),
  nok1Relationship: text('nok1_relationship').notNull().default(''),
  nok1Phone: text('nok1_phone').notNull().default(''),
  nok1Address: text('nok1_address').notNull().default(''),
  nok2Name: text('nok2_name').notNull().default(''),
  nok2Relationship: text('nok2_relationship').notNull().default(''),
  nok2Phone: text('nok2_phone').notNull().default(''),
  nok2Address: text('nok2_address').notNull().default(''),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ── Financial: Payments, Receipts, Cash Handovers & Reconciliation ──────────
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  patientId: integer('patient_id').references(() => patients.id, { onDelete: 'restrict' }).notNull(),
  paymentDate: text('payment_date').notNull(), // YYYY-MM-DD
  serviceProvided: text('service_provided').notNull(),
  daysOrSessions: integer('days_or_sessions').notNull().default(1),
  amountRequired: numeric('amount_required', { precision: 14, scale: 2 }).notNull(),
  amountReceived: numeric('amount_received', { precision: 14, scale: 2 }).notNull(),
  outstandingBalance: numeric('outstanding_balance', { precision: 14, scale: 2 }).notNull(),
  paymentMethod: text('payment_method').notNull(), // Taslimu, Simu (M-Pesa/Tigo Pesa/Airtel Money), Benki
  receiptNumber: text('receipt_number').notNull(),
  receptionStaffName: text('reception_staff_name').notNull().default(''),
  recordedByUserId: integer('recorded_by_user_id').references(() => users.id),
  isAdjustment: boolean('is_adjustment').notNull().default(false),
  adjustmentOfPaymentId: integer('adjustment_of_payment_id'),
  adjustmentReason: text('adjustment_reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('payments_patient_idx').on(t.patientId),
  index('payments_date_idx').on(t.paymentDate),
  index('payments_receipt_idx').on(t.receiptNumber),
]);

export const receipts = pgTable('receipts', {
  id: serial('id').primaryKey(),
  receiptNumber: text('receipt_number').notNull().unique(),
  paymentId: integer('payment_id').references(() => payments.id, { onDelete: 'restrict' }).notNull(),
  issuedDate: text('issued_date').notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  issuedByUserId: integer('issued_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cashHandovers = pgTable('cash_handovers', {
  id: serial('id').primaryKey(),
  recordNumber: text('record_number').notNull().unique(), // CH-0001
  handoverDate: text('handover_date').notNull(),
  receiptNumber: text('receipt_number').notNull(),
  amountHandedOver: numeric('amount_handed_over', { precision: 14, scale: 2 }).notNull(),
  amountCounted: numeric('amount_counted', { precision: 14, scale: 2 }),
  difference: numeric('difference', { precision: 14, scale: 2 }),
  receptionStaffName: text('reception_staff_name').notNull().default(''),
  receptionUserId: integer('reception_user_id').references(() => users.id),
  accountantName: text('accountant_name').notNull().default(''),
  accountantUserId: integer('accountant_user_id').references(() => users.id),
  status: text('status').notNull().default('pending'), // pending, reconciled, discrepancy
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('cash_handovers_date_idx').on(t.handoverDate),
]);

export const cashReconciliations = pgTable('cash_reconciliations', {
  id: serial('id').primaryKey(),
  handoverId: integer('handover_id').references(() => cashHandovers.id, { onDelete: 'restrict' }).notNull(),
  previousCounted: numeric('previous_counted', { precision: 14, scale: 2 }),
  newCounted: numeric('new_counted', { precision: 14, scale: 2 }).notNull(),
  previousDifference: numeric('previous_difference', { precision: 14, scale: 2 }),
  newDifference: numeric('new_difference', { precision: 14, scale: 2 }).notNull(),
  reason: text('reason').notNull().default(''),
  reconciledByUserId: integer('reconciled_by_user_id').references(() => users.id).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ── Expenses & Approval Workflow (Separation of Duties) ─────────────────────
export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  recordNumber: text('record_number').notNull().unique(), // EX-0001
  expenseDate: text('expense_date').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  requestingStaffName: text('requesting_staff_name').notNull(),
  requesterUserId: integer('requester_user_id').references(() => users.id).notNull(),
  approvalStatus: text('approval_status').notNull().default('Inasubiri'), // Inasubiri, Imeidhinishwa, Imekataliwa
  coordinatorName: text('coordinator_name').notNull().default(''),
  coordinatorUserId: integer('coordinator_user_id').references(() => users.id),
  evidenceNumber: text('evidence_number').notNull().default(''),
  rejectionReason: text('rejection_reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('expenses_date_idx').on(t.expenseDate),
  index('expenses_status_idx').on(t.approvalStatus),
]);

export const expenseApprovals = pgTable('expense_approvals', {
  id: serial('id').primaryKey(),
  expenseId: integer('expense_id').references(() => expenses.id, { onDelete: 'restrict' }).notNull(),
  decision: text('decision').notNull(), // Imeidhinishwa, Imekataliwa
  decidedByUserId: integer('decided_by_user_id').references(() => users.id).notNull(),
  decidedByName: text('decided_by_name').notNull(),
  amountAtDecision: numeric('amount_at_decision', { precision: 14, scale: 2 }).notNull(),
  reason: text('reason').notNull().default(''),
  decidedAt: timestamp('decided_at').defaultNow().notNull(),
});

// ── Patient Feedback & Collector / Follow-up Feedback ───────────────────────
// Note: "Maoni ya Aliyemchukua / Kumfuata" — NO waiting-time / muda wa kusubiri field!
export const patientFeedback = pgTable('patient_feedback', {
  id: serial('id').primaryKey(),
  departureDate: text('departure_date').notNull(),
  patientId: integer('patient_id').references(() => patients.id, { onDelete: 'restrict' }).notNull(),
  attendantId: integer('attendant_id').references(() => attendants.id),
  attendantName: text('attendant_name').notNull().default(''),
  receptionHospitality: integer('reception_hospitality').notNull(), // 1..4
  medicalOrPrayerService: integer('medical_or_prayer_service').notNull(), // 1..4
  attendantService: integer('attendant_service').notNull(), // 1..4
  cleanlinessEnvironment: integer('cleanliness_environment').notNull(), // 1..4
  accommodationFood: integer('accommodation_food').notNull(), // 1..4
  paymentReceiptTransparency: integer('payment_receipt_transparency').notNull(), // 1..4
  currentHealthCondition: text('current_health_condition').notNull().default(''),
  wouldRecommend: text('would_recommend').notNull().default('Ndiyo'), // Ndiyo, Hapana
  requiresFollowUp: text('requires_follow_up').notNull().default('Hapana'), // Ndiyo, Hapana
  comments: text('comments').notNull().default(''),
  recordedByUserId: integer('recorded_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('patient_feedback_date_idx').on(t.departureDate),
  index('patient_feedback_patient_idx').on(t.patientId),
]);

export const collectorFeedback = pgTable('collector_feedback', {
  id: serial('id').primaryKey(),
  feedbackDate: text('feedback_date').notNull(),
  patientId: integer('patient_id').references(() => patients.id, { onDelete: 'restrict' }).notNull(),
  collectorName: text('collector_name').notNull(),
  relationship: text('relationship').notNull().default(''),
  phone: text('phone').notNull().default(''),
  receptionHospitality: integer('reception_hospitality').notNull(), // 1..4
  communicationCondition: integer('communication_condition').notNull(), // 1..4
  cleanlinessEnvironment: integer('cleanliness_environment').notNull(), // 1..4
  paymentReceiptTransparency: integer('payment_receipt_transparency').notNull(), // 1..4
  patientConditionAtCollection: text('patient_condition_at_collection').notNull().default(''),
  wouldRecommend: text('would_recommend').notNull().default('Ndiyo'), // Ndiyo, Hapana
  needsCoordinatorContact: text('needs_coordinator_contact').notNull().default('Hapana'), // Ndiyo, Hapana
  comments: text('comments').notNull().default(''),
  recordedByUserId: integer('recorded_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('collector_feedback_date_idx').on(t.feedbackDate),
  index('collector_feedback_patient_idx').on(t.patientId),
]);

// ── Appointments, Projects & Spiritual Care ─────────────────────────────────
export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  leadUserId: integer('lead_user_id').references(() => users.id),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull().default(''),
  status: text('status').notNull().default('active'), // planned, active, completed, on_hold
  notes: text('notes').notNull().default(''),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appointments = pgTable('appointments', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  patientId: integer('patient_id').references(() => patients.id, { onDelete: 'set null' }),
  projectId: integer('project_id').references(() => projects.id, { onDelete: 'set null' }),
  appointmentDate: text('appointment_date').notNull(), // YYYY-MM-DD
  appointmentTime: text('appointment_time').notNull().default('09:00'),
  assignedUserId: integer('assigned_user_id').references(() => users.id),
  assignedStaffName: text('assigned_staff_name').notNull().default(''),
  description: text('description').notNull().default(''),
  status: text('status').notNull().default('scheduled'), // scheduled, completed, cancelled, follow_up
  followUpStatus: text('follow_up_status').notNull().default('none'), // none, pending, done
  notes: text('notes').notNull().default(''),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('appointments_date_idx').on(t.appointmentDate),
]);

export const spiritualCareRecords = pgTable('spiritual_care_records', {
  id: serial('id').primaryKey(),
  patientId: integer('patient_id').references(() => patients.id, { onDelete: 'restrict' }).notNull(),
  attendantId: integer('attendant_id').references(() => attendants.id),
  attendantUserId: integer('attendant_user_id').references(() => users.id),
  careDate: text('care_date').notNull(), // YYYY-MM-DD
  activity: text('activity').notNull(),
  notes: text('notes').notNull().default(''),
  requiresFollowUp: text('requires_follow_up').notNull().default('Hapana'), // Ndiyo, Hapana
  followUpDate: text('follow_up_date').notNull().default(''),
  status: text('status').notNull().default('ongoing'), // ongoing, completed, follow_up_needed
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('spiritual_care_date_idx').on(t.careDate),
  index('spiritual_care_patient_idx').on(t.patientId),
]);

// ── Quarterly Report Narratives (Sections 8–11) ─────────────────────────────
export const quarterlyNarratives = pgTable('quarterly_narratives', {
  id: serial('id').primaryKey(),
  quarterStartMonth: text('quarter_start_month').notNull().unique(), // YYYY-MM (cell B4 equivalent)
  section8Challenges: text('section8_challenges').notNull().default(''),
  section9Achievements: text('section9_achievements').notNull().default(''),
  section10Lessons: text('section10_lessons').notNull().default(''),
  section11Recommendations: text('section11_recommendations').notNull().default(''),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ── Audit Logs, System Settings, Migrations & Backups ───────────────────────
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  userName: text('user_name').notNull().default('System'),
  userRole: text('user_role').notNull().default('system'),
  action: text('action').notNull(),
  module: text('module').notNull(),
  recordRef: text('record_ref').notNull().default(''),
  previousValue: jsonb('previous_value'),
  newValue: jsonb('new_value'),
  decision: text('decision').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('audit_logs_created_idx').on(t.createdAt),
  index('audit_logs_module_idx').on(t.module),
]);

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').notNull(),
  description: text('description').notNull().default(''),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const migrationLogs = pgTable('migration_logs', {
  id: serial('id').primaryKey(),
  sourceName: text('source_name').notNull(),
  sourceType: text('source_type').notNull(), // xlsx, json
  importedCount: integer('imported_count').notNull().default(0),
  skippedCount: integer('skipped_count').notNull().default(0),
  errorCount: integer('error_count').notNull().default(0),
  details: jsonb('details').notNull(),
  executedByUserId: integer('executed_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const backupRecords = pgTable('backup_records', {
  id: serial('id').primaryKey(),
  label: text('label').notNull(),
  backupType: text('backup_type').notNull().default('manual'), // manual, pre_migration, scheduled
  recordCounts: jsonb('record_counts').notNull(),
  checksumSha256: text('checksum_sha256').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  verified: boolean('verified').notNull().default(true),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
