export type Lang = 'en' | 'sw';

export const ROLE_CODES = {
  ADMINISTRATOR: 'administrator',
  ACCOUNTANT: 'accountant',
  RECEPTION: 'reception',
  COORDINATOR: 'coordinator',
  CATECHIST: 'catechist',
  CARETAKER: 'caretaker',
  SPIRITUAL_ATTENDANT: 'spiritual_attendant',
} as const;

export type RoleCode = (typeof ROLE_CODES)[keyof typeof ROLE_CODES];

export const PERMISSION_MODULES = [
  'dashboard',
  'patients',
  'patient_edits',
  'next_of_kin',
  'payments',
  'cash_handovers',
  'expenses',
  'patient_feedback',
  'collector_feedback',
  'appointments',
  'spiritual_care',
  'attendants',
  'staff',
  'attendance',
  'reports',
  'audit_logs',
  'settings',
  'migrations',
  'backups',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export const PERMISSION_ACTIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'reject',
  'export',
  'print',
  'manage',
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const SEED_ROLES: Array<{
  code: RoleCode;
  nameEn: string;
  nameSw: string;
  descriptionEn: string;
  descriptionSw: string;
}> = [
  {
    code: 'administrator',
    nameEn: 'Administrator',
    nameSw: 'Msimamizi Mkuu',
    descriptionEn: 'Full system administration, accounts, permissions, oversight, backups, and settings.',
    descriptionSw: 'Usimamizi kamili wa mfumo, akaunti, ruhusa, ripoti, nakala za hifadhi na mipangilio.',
  },
  {
    code: 'accountant',
    nameEn: 'Accountant',
    nameSw: 'Mhasibu',
    descriptionEn: 'Financial dashboard, payments, outstanding balances, cash reconciliation, and financial reports.',
    descriptionSw: 'Dashibodi ya fedha, malipo, madeni, uhakiki wa fedha taslimu na ripoti za fedha.',
  },
  {
    code: 'reception',
    nameEn: 'Reception',
    nameSw: 'Mapokezi',
    descriptionEn: 'Patient registration, next of kin, payment receipts, reception balances, and feedback intake.',
    descriptionSw: 'Usajili wa wagonjwa, ndugu wa karibu, risiti za malipo, salio na maoni.',
  },
  {
    code: 'coordinator',
    nameEn: 'Coordinator',
    nameSw: 'Mratibu',
    descriptionEn: 'Expense review & approvals (separation of duties), patient and collector feedback. No general Add Record.',
    descriptionSw: 'Uidhinishaji wa matumizi na mapitio ya maoni ya wagonjwa na waliowafuata. Hakuna ongeza rekodi ya jumla.',
  },
  {
    code: 'catechist',
    nameEn: 'Catechist',
    nameSw: 'Katekista',
    descriptionEn: 'Configurable role. Defaults to deny sensitive patient and financial data until confirmed by Admin.',
    descriptionSw: 'Jukumu linaloweza kusanidiwa. Hakuna ruhusa ya siri mpaka ithibitishwe na Msimamizi.',
  },
  {
    code: 'caretaker',
    nameEn: 'Centre Caretaker',
    nameSw: 'Mlezi wa Kituo',
    descriptionEn: 'Configurable role for centre responsibilities. Defaults to deny until explicitly configured.',
    descriptionSw: 'Jukumu la malezi ya kituo. Hakuna ruhusa ya siri mpaka ithibitishwe na Msimamizi.',
  },
  {
    code: 'spiritual_attendant',
    nameEn: 'Spiritual Attendant',
    nameSw: 'Mhudumu wa Kiroho',
    descriptionEn: 'Restricted view without general dashboard: Patient Feedback, Projects/Appointments, and Spiritual Care only.',
    descriptionSw: 'Mwonekano maalum bila dashibodi ya jumla: Maoni ya Mgonjwa, Miradi/Miadi na Huduma za Kiroho pekee.',
  },
];

// Default deny-by-default permission grants per role
export const DEFAULT_ROLE_GRANTS: Record<RoleCode, Record<string, string[]>> = {
  administrator: Object.fromEntries(
    PERMISSION_MODULES.map((m) => [m, [...PERMISSION_ACTIONS]])
  ),
  accountant: {
    dashboard: ['view'],
    patients: ['view'], // read-only reference for payment balances, no edit/create
    payments: ['view', 'create', 'export', 'print'],
    cash_handovers: ['view', 'create', 'edit', 'approve', 'export', 'print'],
    expenses: ['view', 'create', 'export', 'print'],
    reports: ['view', 'export', 'print'],
    audit_logs: ['view'], // limited to financial context in API
  },
  reception: {
    dashboard: ['view'],
    patients: ['view', 'create', 'edit'],
    patient_edits: ['view', 'create'],
    next_of_kin: ['view', 'create', 'edit'],
    payments: ['view', 'create', 'print'],
    cash_handovers: ['view', 'create'], // cannot approve/reconcile own handover
    expenses: ['view', 'create'],
    patient_feedback: ['view', 'create'],
    collector_feedback: ['view', 'create'],
    appointments: ['view', 'create'],
  },
  coordinator: {
    dashboard: ['view'], // restricted coordinator view — NO general Add Record
    expenses: ['view', 'approve', 'reject', 'export', 'print'],
    patient_feedback: ['view', 'export', 'print'],
    collector_feedback: ['view', 'export', 'print'],
    reports: ['view', 'export', 'print'],
    patient_edits: ['view'], // approval authority configurable via settings
  },
  catechist: {
    // Deny by default until organization confirms duties
  },
  caretaker: {
    // Deny by default until organization confirms duties
  },
  spiritual_attendant: {
    // NO dashboard access! Only the 3 authorized modules:
    patient_feedback: ['view', 'create'],
    appointments: ['view', 'create', 'edit'],
    spiritual_care: ['view', 'create', 'edit'],
  },
};

export const RATING_SCALE = [
  { value: 4, labelSw: 'Nzuri sana', labelEn: 'Excellent' },
  { value: 3, labelSw: 'Nzuri', labelEn: 'Good' },
  { value: 2, labelSw: 'Wastani', labelEn: 'Fair' },
  { value: 1, labelSw: 'Hafifu', labelEn: 'Poor' },
] as const;

export const RATING_LABEL_MAP: Record<number, { sw: string; en: string }> = {
  4: { sw: 'Nzuri sana', en: 'Excellent' },
  3: { sw: 'Nzuri', en: 'Good' },
  2: { sw: 'Wastani', en: 'Fair' },
  1: { sw: 'Hafifu', en: 'Poor' },
};

export const EXPENSE_STATUSES = [
  { value: 'Inasubiri', labelEn: 'Pending', labelSw: 'Inasubiri' },
  { value: 'Imeidhinishwa', labelEn: 'Approved', labelSw: 'Imeidhinishwa' },
  { value: 'Imekataliwa', labelEn: 'Rejected', labelSw: 'Imekataliwa' },
] as const;

export const DEFAULT_DROPDOWN_OPTIONS: Array<{
  groupKey: string;
  value: string;
  labelEn: string;
  labelSw: string;
  sortOrder: number;
}> = [
  // Service category
  { groupKey: 'service_category', value: 'Mwanaume', labelEn: 'Mwanaume (Male)', labelSw: 'Mwanaume', sortOrder: 1 },
  { groupKey: 'service_category', value: 'Mwanamke', labelEn: 'Mwanamke (Female)', labelSw: 'Mwanamke', sortOrder: 2 },
  { groupKey: 'service_category', value: 'Wanandoa', labelEn: 'Wanandoa (Couple)', labelSw: 'Wanandoa', sortOrder: 3 },
  // Marital status
  { groupKey: 'marital_status', value: 'Hajaoa/Hajaolewa', labelEn: 'Single (Hajaoa/Hajaolewa)', labelSw: 'Hajaoa/Hajaolewa', sortOrder: 1 },
  { groupKey: 'marital_status', value: 'Ameoa/Ameolewa', labelEn: 'Married (Ameoa/Ameolewa)', labelSw: 'Ameoa/Ameolewa', sortOrder: 2 },
  { groupKey: 'marital_status', value: 'Mjane/Mgane', labelEn: 'Widowed (Mjane/Mgane)', labelSw: 'Mjane/Mgane', sortOrder: 3 },
  { groupKey: 'marital_status', value: 'Ametengana/Talaka', labelEn: 'Separated/Divorced', labelSw: 'Ametengana/Talaka', sortOrder: 4 },
  // Referral source
  { groupKey: 'referral_source', value: 'Kanisani/Parokiani', labelEn: 'Church / Parish', labelSw: 'Kanisani/Parokiani', sortOrder: 1 },
  { groupKey: 'referral_source', value: 'Tangazo la kanisa', labelEn: 'Church Announcement', labelSw: 'Tangazo la kanisa', sortOrder: 2 },
  { groupKey: 'referral_source', value: 'Rafiki/Ndugu', labelEn: 'Friend / Relative', labelSw: 'Rafiki/Ndugu', sortOrder: 3 },
  { groupKey: 'referral_source', value: 'Mgonjwa wa awali', labelEn: 'Former Patient', labelSw: 'Mgonjwa wa awali', sortOrder: 4 },
  { groupKey: 'referral_source', value: 'Redio/TV', labelEn: 'Radio / TV', labelSw: 'Redio/TV', sortOrder: 5 },
  { groupKey: 'referral_source', value: 'Mitandao ya kijamii', labelEn: 'Social Media', labelSw: 'Mitandao ya kijamii', sortOrder: 6 },
  { groupKey: 'referral_source', value: 'Kipeperushi/Bango', labelEn: 'Flyer / Banner', labelSw: 'Kipeperushi/Bango', sortOrder: 7 },
  { groupKey: 'referral_source', value: 'Kiongozi wa dini', labelEn: 'Religious Leader', labelSw: 'Kiongozi wa dini', sortOrder: 8 },
  { groupKey: 'referral_source', value: 'Hospitali/Daktari', labelEn: 'Hospital / Doctor', labelSw: 'Hospitali/Daktari', sortOrder: 9 },
  { groupKey: 'referral_source', value: 'Mengineyo (andika)', labelEn: 'Other (specify)', labelSw: 'Mengineyo (andika)', sortOrder: 10 },
  // Payment method
  { groupKey: 'payment_method', value: 'Taslimu', labelEn: 'Cash (Taslimu)', labelSw: 'Taslimu', sortOrder: 1 },
  { groupKey: 'payment_method', value: 'Simu (M-Pesa/Tigo Pesa/Airtel Money)', labelEn: 'Mobile Money (M-Pesa/Tigo Pesa/Airtel Money)', labelSw: 'Simu (M-Pesa/Tigo Pesa/Airtel Money)', sortOrder: 2 },
  { groupKey: 'payment_method', value: 'Benki', labelEn: 'Bank (Benki)', labelSw: 'Benki', sortOrder: 3 },
  // Expense categories
  { groupKey: 'expense_category', value: 'Bill ya Umeme', labelEn: 'Electricity Bill (Bill ya Umeme)', labelSw: 'Bill ya Umeme', sortOrder: 1 },
  { groupKey: 'expense_category', value: 'Bajeti ya Chakula', labelEn: 'Food Budget (Bajeti ya Chakula)', labelSw: 'Bajeti ya Chakula', sortOrder: 2 },
  { groupKey: 'expense_category', value: 'Bajeti ya Malazi', labelEn: 'Accommodation Budget (Bajeti ya Malazi)', labelSw: 'Bajeti ya Malazi', sortOrder: 3 },
  { groupKey: 'expense_category', value: 'Bajeti ya Usafi', labelEn: 'Cleanliness Budget (Bajeti ya Usafi)', labelSw: 'Bajeti ya Usafi', sortOrder: 4 },
  { groupKey: 'expense_category', value: 'Mahitaji ya Dharura', labelEn: 'Emergency Needs (Mahitaji ya Dharura)', labelSw: 'Mahitaji ya Dharura', sortOrder: 5 },
  // Yes/No
  { groupKey: 'yes_no', value: 'Ndiyo', labelEn: 'Yes (Ndiyo)', labelSw: 'Ndiyo', sortOrder: 1 },
  { groupKey: 'yes_no', value: 'Hapana', labelEn: 'No (Hapana)', labelSw: 'Hapana', sortOrder: 2 },
];

export const UNRESOLVED_REQUIREMENTS_REGISTER = [
  {
    id: 1,
    questionEn: 'What exactly does the handwritten note "Record kwa Father" mean?',
    questionSw: 'Maelezo yaliyoandikwa kwa mkono "Record kwa Father" yanamaanisha nini hasa?',
    defaultApplied: 'No separate Father module invented. Awaiting clarification from administration.',
    status: 'open',
  },
  {
    id: 2,
    questionEn: 'Which formal patient fields may be edited directly, and which require approval?',
    questionSw: 'Ni taarifa zipi rasmi za mgonjwa zinaweza kuhaririwa moja kwa moja na zipi zinahitaji kibali?',
    defaultApplied: 'File number locked permanently. Name, arrival date, service category, and age require approval workflow for non-admins.',
    status: 'open',
  },
  {
    id: 3,
    questionEn: 'Who is authorized to approve formal patient-record edit requests?',
    questionSw: 'Nani mwenye mamlaka ya kuidhinisha maombi ya kubadilisha taarifa rasmi za mgonjwa?',
    defaultApplied: 'Configurable in System Settings (currently Administrator only).',
    status: 'open',
  },
  {
    id: 4,
    questionEn: 'What is the official list of services provided ("Huduma iliyotolewa")?',
    questionSw: 'Orodha rasmi ya huduma zinazotolewa ("Huduma iliyotolewa") ni ipi?',
    defaultApplied: 'No invented services added. Administrators configure official options under Settings.',
    status: 'open',
  },
  {
    id: 5,
    questionEn: 'What are the names of Attendants 3, 4, and 5?',
    questionSw: 'Majina ya Wahudumu namba 3, 4 na 5 ni yapi?',
    defaultApplied: 'Positions 1 & 2 preserve Mwalimu Stive Dennis and Judith Sulle. Slots 3–5 remain unassigned.',
    status: 'open',
  },
  {
    id: 6,
    questionEn: 'What exact duties and permissions should Katekista (Catechist) have?',
    questionSw: 'Katekista anapaswa kuwa na majukumu na ruhusa zipi hasa?',
    defaultApplied: 'Deny-by-default (no patient or financial access) until configured in Permission Matrix.',
    status: 'open',
  },
  {
    id: 7,
    questionEn: 'What exact duties and permissions should Mlezi wa Kituo (Centre Caretaker) have?',
    questionSw: 'Mlezi wa Kituo anapaswa kuwa na majukumu na ruhusa zipi hasa?',
    defaultApplied: 'Deny-by-default (no patient or financial access) until configured in Permission Matrix.',
    status: 'open',
  },
  {
    id: 8,
    questionEn: 'Are Coordinators allowed to create expense requests, or only review/approve others?',
    questionSw: 'Je, Mratibu anaruhusiwa kutengeneza maombi ya matumizi au kuidhinisha ya wengine tu?',
    defaultApplied: 'Coordinator can only review, approve, and reject requests submitted by other staff (strict separation of duties).',
    status: 'open',
  },
];

export const PROTECTED_PATIENT_FIELDS = [
  'fullName',
  'arrivalDate',
  'serviceCategory',
  'age',
  'maritalStatus',
] as const;

export const SCRIPTURE_ENCOURAGEMENTS = [
  {
    ref: '1 Kings 19:8',
    en: 'Strengthened by that food, he traveled forty days and forty nights until he reached Horeb, the mountain of God.',
    sw: 'Akainuka, akala na kunywa, akatembea kwa nguvu ya chakula hicho siku arobaini mchana na usiku hata akafika Horebu, mlima wa Mungu.',
  },
  {
    ref: 'Matthew 11:28',
    en: 'Come to me, all you who are weary and burdened, and I will give you rest.',
    sw: 'Njooni kwangu, ninyi nyote msumbukao na wenye kulemewa na mizigo, nami nitawapumzisha.',
  },
  {
    ref: 'Psalm 121:1–2',
    en: 'I lift up my eyes to the mountains—where does my help come from? My help comes from the Lord, the Maker of heaven and earth.',
    sw: 'Nitayainua macho yangu niitazame milima; msaada wangu utatoka wapi? Msaada wangu u katika Bwana, aliyezifanya mbingu na nchi.',
  },
  {
    ref: 'Psalm 23:2–3',
    en: 'He makes me lie down in green pastures, he leads me beside quiet waters, he refreshes my soul.',
    sw: 'Katika malisho ya majani mabichi hunilaza, kando ya maji ya utulivu huniongoza. Hunihuisha nafsi yangu.',
  },
  {
    ref: 'Colossians 3:23',
    en: 'Whatever you do, work at it with all your heart, as working for the Lord.',
    sw: 'Lo lote mfanyalo, lifanyeni kwa moyo, kama kwa Bwana, wala si kwa wanadamu.',
  },
];
