import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import {
  attachAuth,
  clearSessionCookie,
  createSession,
  requireAuth,
  revokeSession,
  setSessionCookie,
} from './server/auth.ts';
import {
  cleanupExpiredSessions,
  createUserWorkspaceDefaults,
  db,
  DEMO_USER_EMAIL,
  hashPassword,
  initializeDatabase,
  verifyPassword,
} from './server/db.ts';
import { generateTaxAssistantReply } from './server/gemini.ts';
import {
  compareTaxRegimes,
  DEFAULT_DEDUCTIONS_INPUT,
  DEFAULT_INCOME_INPUT,
  type DeductionsInput,
  type IncomeInput,
  type TaxpayerProfileInput,
} from './src/lib/taxEngine.ts';
import {
  INDIAN_TAX_RULES,
  type AgeCategory,
  type EmploymentType,
  type FinancialYearId,
  type TaxRegime,
} from './src/lib/taxRules.ts';

initializeDatabase();
cleanupExpiredSessions();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(attachAuth);

const FYSchema = z.enum(['2026-27', '2025-26', '2024-25']);
const RegimeSchema = z.enum(['new', 'old']);
const AgeSchema = z.enum(['below_60', 'senior_60_79', 'super_senior_80_plus']);
const EmploymentSchema = z.enum(['salaried_private', 'salaried_govt', 'self_employed', 'pensioner']);
const NonNegNum = z.number().finite().min(0).max(1_000_000_000);

const RegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address').max(120),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
});

const LoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(120),
  password: z.string().min(1, 'Password is required').max(128),
});

const ProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  panMasked: z.string().trim().max(20).optional(),
  ageCategory: AgeSchema.optional(),
  employmentType: EmploymentSchema.optional(),
  isResident: z.boolean().optional(),
  cityType: z.enum(['metro', 'non_metro']).optional(),
  preferredFy: FYSchema.optional(),
  preferredRegime: RegimeSchema.optional(),
  themePreference: z.enum(['light', 'dark']).optional(),
});

const PasswordUpdateSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

const IncomeSchema = z.object({
  annualSalary: NonNegNum,
  basicSalary: NonNegNum,
  da: NonNegNum,
  hraReceived: NonNegNum,
  rentPaid: NonNegNum,
  isMetro: z.boolean(),
  otherAllowances: NonNegNum,
  exemptAllowances: NonNegNum,
  businessIncome: NonNegNum,
  rentalIncome: NonNegNum,
  municipalTaxesPaid: NonNegNum,
  letOutLoanInterest: NonNegNum,
  selfOccupiedLoanInterest: NonNegNum,
  savingsInterest: NonNegNum,
  fdOtherInterest: NonNegNum,
  otherIncome: NonNegNum,
  professionalTax: NonNegNum,
});

const DeductionsSchema = z.object({
  section80C: NonNegNum,
  section80CCD1B: NonNegNum,
  section80CCD2: NonNegNum,
  section80DSelf: NonNegNum,
  section80DParents: NonNegNum,
  parentsAreSenior: z.boolean(),
  section80E: NonNegNum,
  section80G: NonNegNum,
  section80TTATTB: NonNegNum,
  otherDeductions: NonNegNum,
});

const SaveCalculationSchema = z.object({
  financialYear: FYSchema,
  label: z.string().trim().min(1).max(100),
  selectedRegime: RegimeSchema,
  income: IncomeSchema,
  deductions: DeductionsSchema,
});

const ChatSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a question').max(1500),
  financialYear: FYSchema.default('2026-27'),
});

const ReportCreateSchema = z.object({
  financialYear: FYSchema,
  reportTitle: z.string().trim().min(2).max(120).optional(),
  reportType: z.enum(['comprehensive', 'comparison', 'optimization']).default('comprehensive'),
});

function formatProfileRow(row: Record<string, unknown>, email: string) {
  return {
    userId: String(row.user_id),
    email,
    fullName: String(row.full_name || 'Taxpayer'),
    panMasked: String(row.pan_masked || ''),
    ageCategory: (row.age_category as AgeCategory) || 'below_60',
    employmentType: (row.employment_type as EmploymentType) || 'salaried_private',
    isResident: Boolean(row.is_resident),
    cityType: (row.city_type as 'metro' | 'non_metro') || 'metro',
    preferredFy: (row.preferred_fy as FinancialYearId) || '2026-27',
    preferredRegime: (row.preferred_regime as TaxRegime) || 'new',
    themePreference: (row.theme_preference as 'light' | 'dark') || 'light',
    avatarUrl: String(row.avatar_url || ''),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function getProfileForUser(userId: string) {
  const row = db.prepare(`
    SELECT u.email, p.*
    FROM users u
    JOIN user_profiles p ON p.user_id = u.id
    WHERE u.id = ?
  `).get(userId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return formatProfileRow(row, String(row.email));
}

function getTaxDataForUser(userId: string, fy: FinancialYearId): { income: IncomeInput; deductions: DeductionsInput } {
  const incRow = db.prepare(`
    SELECT * FROM income_details WHERE user_id = ? AND financial_year = ?
  `).get(userId, fy) as Record<string, unknown> | undefined;

  const dedRow = db.prepare(`
    SELECT * FROM deductions WHERE user_id = ? AND financial_year = ?
  `).get(userId, fy) as Record<string, unknown> | undefined;

  const income: IncomeInput = incRow
    ? {
        annualSalary: Number(incRow.annual_salary) || 0,
        basicSalary: Number(incRow.basic_salary) || 0,
        da: Number(incRow.da) || 0,
        hraReceived: Number(incRow.hra_received) || 0,
        rentPaid: Number(incRow.rent_paid) || 0,
        isMetro: Boolean(incRow.is_metro),
        otherAllowances: Number(incRow.other_allowances) || 0,
        exemptAllowances: Number(incRow.exempt_allowances) || 0,
        businessIncome: Number(incRow.business_income) || 0,
        rentalIncome: Number(incRow.rental_income) || 0,
        municipalTaxesPaid: Number(incRow.municipal_taxes_paid) || 0,
        letOutLoanInterest: Number(incRow.let_out_loan_interest) || 0,
        selfOccupiedLoanInterest: Number(incRow.self_occupied_loan_interest) || 0,
        savingsInterest: Number(incRow.savings_interest) || 0,
        fdOtherInterest: Number(incRow.fd_other_interest) || 0,
        otherIncome: Number(incRow.other_income) || 0,
        professionalTax: Number(incRow.professional_tax) || 0,
      }
    : { ...DEFAULT_INCOME_INPUT };

  const deductions: DeductionsInput = dedRow
    ? {
        section80C: Number(dedRow.section_80c) || 0,
        section80CCD1B: Number(dedRow.section_80ccd_1b) || 0,
        section80CCD2: Number(dedRow.section_80ccd_2) || 0,
        section80DSelf: Number(dedRow.section_80d_self) || 0,
        section80DParents: Number(dedRow.section_80d_parents) || 0,
        parentsAreSenior: Boolean(dedRow.parents_are_senior),
        section80E: Number(dedRow.section_80e) || 0,
        section80G: Number(dedRow.section_80g) || 0,
        section80TTATTB: Number(dedRow.section_80tta_ttb) || 0,
        otherDeductions: Number(dedRow.other_deductions) || 0,
      }
    : { ...DEFAULT_DEDUCTIONS_INPUT };

  return { income, deductions };
}

function handleZodError(res: Response, parsed: z.ZodSafeParseError<unknown>) {
  const first = parsed.error.issues[0];
  res.status(400).json({ error: first?.message || 'Invalid input provided.' });
}

// ---------- Public Tax Rules Endpoint ----------
app.get('/api/tax-rules', (_req: Request, res: Response) => {
  res.json({ rules: INDIAN_TAX_RULES });
});

// ---------- Public Stateless Calculation Preview ----------
app.post('/api/tax-calculate', (req: Request, res: Response) => {
  const parsed = z
    .object({
      financialYear: FYSchema,
      income: IncomeSchema,
      deductions: DeductionsSchema,
      profile: z.object({
        ageCategory: AgeSchema,
        employmentType: EmploymentSchema,
        isResident: z.boolean(),
      }),
    })
    .safeParse(req.body);

  if (!parsed.success) return handleZodError(res, parsed);
  const comparison = compareTaxRegimes(
    parsed.data.financialYear,
    parsed.data.income,
    parsed.data.deductions,
    parsed.data.profile
  );
  res.json(comparison);
});

// ---------- Authentication ----------
app.post('/api/auth/register', (req: Request, res: Response) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed);

  const email = parsed.data.email.toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    return;
  }

  const userId = crypto.randomUUID();
  const { hash, salt } = hashPassword(parsed.data.password);
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(`
      INSERT INTO users (id, email, password_hash, password_salt, role, created_at)
      VALUES (?, ?, ?, ?, 'user', ?)
    `).run(userId, email, hash, salt, now);
    createUserWorkspaceDefaults(userId, parsed.data.fullName);
  })();

  const session = createSession(userId);
  setSessionCookie(res, session.token);

  const profile = getProfileForUser(userId);
  res.status(201).json({
    token: session.token,
    user: { id: userId, email, role: 'user' },
    profile,
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed);

  const email = parsed.data.email.toLowerCase();
  const user = db.prepare(`
    SELECT id, email, password_hash, password_salt, role FROM users WHERE email = ?
  `).get(email) as { id: string; email: string; password_hash: string; password_salt: string; role: string } | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash, user.password_salt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const session = createSession(user.id);
  setSessionCookie(res, session.token);
  const profile = getProfileForUser(user.id);

  res.json({
    token: session.token,
    user: { id: user.id, email: user.email, role: user.role },
    profile,
  });
});

// One-click sandbox sample account loader for testing pre-populated Indian tax data
app.post('/api/auth/demo', (_req: Request, res: Response) => {
  const user = db.prepare(`
    SELECT id, email, role FROM users WHERE email = ?
  `).get(DEMO_USER_EMAIL) as { id: string; email: string; role: string } | undefined;

  if (!user) {
    res.status(404).json({ error: 'Sample taxpayer account is unavailable.' });
    return;
  }

  const session = createSession(user.id);
  setSessionCookie(res, session.token);
  const profile = getProfileForUser(user.id);

  res.json({
    token: session.token,
    user: { id: user.id, email: user.email, role: user.role },
    profile,
    isSampleAccount: true,
  });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  revokeSession(req.rawSessionToken);
  clearSessionCookie(res);
  res.json({ success: true });
});

app.get('/api/auth/me', (req: Request, res: Response) => {
  if (!req.user) {
    res.json({ authenticated: false, user: null, profile: null });
    return;
  }
  const profile = getProfileForUser(req.user.id);
  res.json({
    authenticated: true,
    user: req.user,
    profile,
    isSampleAccount: req.user.email === DEMO_USER_EMAIL,
  });
});

// ---------- Profile & Settings ----------
app.get('/api/profile', requireAuth, (req: Request, res: Response) => {
  const profile = getProfileForUser(req.user!.id);
  if (!profile) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }
  res.json({ profile, isSampleAccount: req.user!.email === DEMO_USER_EMAIL });
});

app.put('/api/profile', requireAuth, (req: Request, res: Response) => {
  const parsed = ProfileUpdateSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed);

  const current = getProfileForUser(req.user!.id);
  if (!current) {
    res.status(404).json({ error: 'Profile not found.' });
    return;
  }

  const next = {
    fullName: parsed.data.fullName ?? current.fullName,
    panMasked: parsed.data.panMasked ?? current.panMasked,
    ageCategory: parsed.data.ageCategory ?? current.ageCategory,
    employmentType: parsed.data.employmentType ?? current.employmentType,
    isResident: parsed.data.isResident ?? current.isResident,
    cityType: parsed.data.cityType ?? current.cityType,
    preferredFy: parsed.data.preferredFy ?? current.preferredFy,
    preferredRegime: parsed.data.preferredRegime ?? current.preferredRegime,
    themePreference: parsed.data.themePreference ?? current.themePreference,
  };

  db.prepare(`
    UPDATE user_profiles SET
      full_name = ?, pan_masked = ?, age_category = ?, employment_type = ?,
      is_resident = ?, city_type = ?, preferred_fy = ?, preferred_regime = ?,
      theme_preference = ?, updated_at = ?
    WHERE user_id = ?
  `).run(
    next.fullName,
    next.panMasked,
    next.ageCategory,
    next.employmentType,
    next.isResident ? 1 : 0,
    next.cityType,
    next.preferredFy,
    next.preferredRegime,
    next.themePreference,
    new Date().toISOString(),
    req.user!.id
  );

  res.json({ profile: getProfileForUser(req.user!.id) });
});

app.put('/api/profile/password', requireAuth, (req: Request, res: Response) => {
  if (req.user!.email === DEMO_USER_EMAIL) {
    res.status(403).json({ error: 'Password changes are disabled on the shared sample account. Create your own account to test password updates.' });
    return;
  }
  const parsed = PasswordUpdateSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed);

  const user = db.prepare(`
    SELECT password_hash, password_salt FROM users WHERE id = ?
  `).get(req.user!.id) as { password_hash: string; password_salt: string } | undefined;

  if (!user || !verifyPassword(parsed.data.currentPassword, user.password_hash, user.password_salt)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }

  const { hash, salt } = hashPassword(parsed.data.newPassword);
  db.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').run(hash, salt, req.user!.id);
  res.json({ success: true });
});

app.delete('/api/account', requireAuth, (req: Request, res: Response) => {
  if (req.user!.email === DEMO_USER_EMAIL) {
    res.status(403).json({ error: 'The sample taxpayer account cannot be deleted.' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.user!.id);
  clearSessionCookie(res);
  res.json({ success: true });
});

// ---------- Tax Data & Dashboard ----------
app.get('/api/tax-data/:fy', requireAuth, (req: Request, res: Response) => {
  const fyParsed = FYSchema.safeParse(req.params.fy);
  if (!fyParsed.success) return res.status(400).json({ error: 'Invalid financial year.' });

  const fy = fyParsed.data;
  const profile = getProfileForUser(req.user!.id);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const { income, deductions } = getTaxDataForUser(req.user!.id, fy);
  const profileInput: TaxpayerProfileInput = {
    ageCategory: profile.ageCategory,
    employmentType: profile.employmentType,
    isResident: profile.isResident,
  };
  const comparison = compareTaxRegimes(fy, income, deductions, profileInput);

  res.json({ financialYear: fy, income, deductions, comparison });
});

app.put('/api/tax-data/:fy', requireAuth, (req: Request, res: Response) => {
  const fyParsed = FYSchema.safeParse(req.params.fy);
  if (!fyParsed.success) return res.status(400).json({ error: 'Invalid financial year.' });

  const bodyParsed = z
    .object({
      income: IncomeSchema,
      deductions: DeductionsSchema,
    })
    .safeParse(req.body);
  if (!bodyParsed.success) return handleZodError(res, bodyParsed);

  const fy = fyParsed.data;
  const { income, deductions } = bodyParsed.data;
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(`
      INSERT INTO income_details (
        id, user_id, financial_year, annual_salary, basic_salary, da,
        hra_received, rent_paid, is_metro, other_allowances, exempt_allowances,
        business_income, rental_income, municipal_taxes_paid, let_out_loan_interest,
        self_occupied_loan_interest, savings_interest, fd_other_interest,
        other_income, professional_tax, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, financial_year) DO UPDATE SET
        annual_salary = excluded.annual_salary,
        basic_salary = excluded.basic_salary,
        da = excluded.da,
        hra_received = excluded.hra_received,
        rent_paid = excluded.rent_paid,
        is_metro = excluded.is_metro,
        other_allowances = excluded.other_allowances,
        exempt_allowances = excluded.exempt_allowances,
        business_income = excluded.business_income,
        rental_income = excluded.rental_income,
        municipal_taxes_paid = excluded.municipal_taxes_paid,
        let_out_loan_interest = excluded.let_out_loan_interest,
        self_occupied_loan_interest = excluded.self_occupied_loan_interest,
        savings_interest = excluded.savings_interest,
        fd_other_interest = excluded.fd_other_interest,
        other_income = excluded.other_income,
        professional_tax = excluded.professional_tax,
        updated_at = excluded.updated_at
    `).run(
      `inc-${req.user!.id}-${fy}`,
      req.user!.id,
      fy,
      income.annualSalary,
      income.basicSalary,
      income.da,
      income.hraReceived,
      income.rentPaid,
      income.isMetro ? 1 : 0,
      income.otherAllowances,
      income.exemptAllowances,
      income.businessIncome,
      income.rentalIncome,
      income.municipalTaxesPaid,
      income.letOutLoanInterest,
      income.selfOccupiedLoanInterest,
      income.savingsInterest,
      income.fdOtherInterest,
      income.otherIncome,
      income.professionalTax,
      now
    );

    db.prepare(`
      INSERT INTO deductions (
        id, user_id, financial_year, section_80c, section_80ccd_1b, section_80ccd_2,
        section_80d_self, section_80d_parents, parents_are_senior, section_80e,
        section_80g, section_80tta_ttb, other_deductions, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, financial_year) DO UPDATE SET
        section_80c = excluded.section_80c,
        section_80ccd_1b = excluded.section_80ccd_1b,
        section_80ccd_2 = excluded.section_80ccd_2,
        section_80d_self = excluded.section_80d_self,
        section_80d_parents = excluded.section_80d_parents,
        parents_are_senior = excluded.parents_are_senior,
        section_80e = excluded.section_80e,
        section_80g = excluded.section_80g,
        section_80tta_ttb = excluded.section_80tta_ttb,
        other_deductions = excluded.other_deductions,
        updated_at = excluded.updated_at
    `).run(
      `ded-${req.user!.id}-${fy}`,
      req.user!.id,
      fy,
      deductions.section80C,
      deductions.section80CCD1B,
      deductions.section80CCD2,
      deductions.section80DSelf,
      deductions.section80DParents,
      deductions.parentsAreSenior ? 1 : 0,
      deductions.section80E,
      deductions.section80G,
      deductions.section80TTATTB,
      deductions.otherDeductions,
      now
    );
  })();

  const profile = getProfileForUser(req.user!.id)!;
  const comparison = compareTaxRegimes(fy, income, deductions, {
    ageCategory: profile.ageCategory,
    employmentType: profile.employmentType,
    isResident: profile.isResident,
  });

  res.json({ financialYear: fy, income, deductions, comparison });
});

app.get('/api/calculations', requireAuth, (req: Request, res: Response) => {
  const rows = db.prepare(`
    SELECT id, financial_year, label, selected_regime, recommended_regime,
           gross_total_income, old_taxable_income, new_taxable_income,
           old_tax_liability, new_tax_liability, estimated_savings, created_at
    FROM tax_calculations
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 30
  `).all(req.user!.id) as Record<string, unknown>[];

  res.json({
    calculations: rows.map((r) => ({
      id: String(r.id),
      financialYear: String(r.financial_year),
      label: String(r.label),
      selectedRegime: String(r.selected_regime),
      recommendedRegime: String(r.recommended_regime),
      grossTotalIncome: Number(r.gross_total_income),
      oldTaxableIncome: Number(r.old_taxable_income),
      newTaxableIncome: Number(r.new_taxable_income),
      oldTaxLiability: Number(r.old_tax_liability),
      newTaxLiability: Number(r.new_tax_liability),
      estimatedSavings: Number(r.estimated_savings),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/calculations', requireAuth, (req: Request, res: Response) => {
  const parsed = SaveCalculationSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed);

  const profile = getProfileForUser(req.user!.id)!;
  const comparison = compareTaxRegimes(
    parsed.data.financialYear,
    parsed.data.income,
    parsed.data.deductions,
    {
      ageCategory: profile.ageCategory,
      employmentType: profile.employmentType,
      isResident: profile.isResident,
    }
  );

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO tax_calculations (
      id, user_id, financial_year, label, selected_regime, recommended_regime,
      gross_total_income, old_taxable_income, new_taxable_income,
      old_tax_liability, new_tax_liability, estimated_savings, snapshot_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    req.user!.id,
    parsed.data.financialYear,
    parsed.data.label,
    parsed.data.selectedRegime,
    comparison.recommendedRegime,
    comparison.newRegime.grossTotalIncome,
    comparison.oldRegime.taxableIncome,
    comparison.newRegime.taxableIncome,
    comparison.oldRegime.totalTax,
    comparison.newRegime.totalTax,
    comparison.annualSavings,
    JSON.stringify(comparison),
    now
  );

  res.status(201).json({ id, comparison, createdAt: now });
});

app.delete('/api/calculations/:id', requireAuth, (req: Request, res: Response) => {
  const result = db.prepare('DELETE FROM tax_calculations WHERE id = ? AND user_id = ?').run(
    String(req.params.id),
    req.user!.id
  );
  if (result.changes === 0) return res.status(404).json({ error: 'Calculation not found.' });
  res.json({ success: true });
});

// ---------- Tax Reports ----------
app.get('/api/reports', requireAuth, (req: Request, res: Response) => {
  const rows = db.prepare(`
    SELECT id, calculation_id, financial_year, report_title, report_type, summary_json, created_at
    FROM tax_reports
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 30
  `).all(req.user!.id) as Record<string, unknown>[];

  res.json({
    reports: rows.map((r) => ({
      id: String(r.id),
      calculationId: r.calculation_id ? String(r.calculation_id) : null,
      financialYear: String(r.financial_year),
      reportTitle: String(r.report_title),
      reportType: String(r.report_type),
      summary: JSON.parse(String(r.summary_json)),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/reports', requireAuth, (req: Request, res: Response) => {
  const parsed = ReportCreateSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed);

  const fy = parsed.data.financialYear;
  const profile = getProfileForUser(req.user!.id)!;
  const { income, deductions } = getTaxDataForUser(req.user!.id, fy);
  const comparison = compareTaxRegimes(fy, income, deductions, {
    ageCategory: profile.ageCategory,
    employmentType: profile.employmentType,
    isResident: profile.isResident,
  });

  const reportId = crypto.randomUUID();
  const calcId = crypto.randomUUID();
  const now = new Date().toISOString();
  const title =
    parsed.data.reportTitle ||
    `${
      parsed.data.reportType === 'comparison'
        ? 'Regime Comparison'
        : parsed.data.reportType === 'optimization'
        ? 'Tax Optimization Plan'
        : 'Comprehensive Tax Summary'
    } — FY ${fy}`;

  db.transaction(() => {
    db.prepare(`
      INSERT INTO tax_calculations (
        id, user_id, financial_year, label, selected_regime, recommended_regime,
        gross_total_income, old_taxable_income, new_taxable_income,
        old_tax_liability, new_tax_liability, estimated_savings, snapshot_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      calcId,
      req.user!.id,
      fy,
      title,
      profile.preferredRegime,
      comparison.recommendedRegime,
      comparison.newRegime.grossTotalIncome,
      comparison.oldRegime.taxableIncome,
      comparison.newRegime.taxableIncome,
      comparison.oldRegime.totalTax,
      comparison.newRegime.totalTax,
      comparison.annualSavings,
      JSON.stringify(comparison),
      now
    );

    db.prepare(`
      INSERT INTO tax_reports (
        id, user_id, calculation_id, financial_year, report_title, report_type, summary_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reportId,
      req.user!.id,
      calcId,
      fy,
      title,
      parsed.data.reportType,
      JSON.stringify(comparison),
      now
    );
  })();

  res.status(201).json({
    report: {
      id: reportId,
      calculationId: calcId,
      financialYear: fy,
      reportTitle: title,
      reportType: parsed.data.reportType,
      summary: comparison,
      createdAt: now,
    },
  });
});

app.delete('/api/reports/:id', requireAuth, (req: Request, res: Response) => {
  const result = db.prepare('DELETE FROM tax_reports WHERE id = ? AND user_id = ?').run(
    String(req.params.id),
    req.user!.id
  );
  if (result.changes === 0) return res.status(404).json({ error: 'Report not found.' });
  res.json({ success: true });
});

// ---------- AI Tax Assistant ----------
app.get('/api/chat/history', requireAuth, (req: Request, res: Response) => {
  const rows = db.prepare(`
    SELECT id, role, message, context_fy, created_at
    FROM chat_history
    WHERE user_id = ?
    ORDER BY created_at ASC
    LIMIT 100
  `).all(req.user!.id) as Record<string, unknown>[];

  res.json({
    messages: rows.map((r) => ({
      id: String(r.id),
      role: String(r.role) as 'user' | 'assistant',
      message: String(r.message),
      contextFy: String(r.context_fy),
      createdAt: String(r.created_at),
    })),
  });
});

app.post('/api/chat', requireAuth, async (req: Request, res: Response) => {
  const parsed = ChatSchema.safeParse(req.body);
  if (!parsed.success) return handleZodError(res, parsed);

  const userId = req.user!.id;
  const { message, financialYear } = parsed.data;
  const profile = getProfileForUser(userId);
  if (!profile) return res.status(404).json({ error: 'Profile not found.' });

  const { income, deductions } = getTaxDataForUser(userId, financialYear);
  const comparison = compareTaxRegimes(financialYear, income, deductions, {
    ageCategory: profile.ageCategory,
    employmentType: profile.employmentType,
    isResident: profile.isResident,
  });

  const priorRows = db.prepare(`
    SELECT role, message FROM chat_history
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 10
  `).all(userId) as { role: 'user' | 'assistant'; message: string }[];
  const priorHistory = priorRows.reverse();

  try {
    const reply = await generateTaxAssistantReply(message, priorHistory, comparison, profile.fullName);

    const userMsgId = crypto.randomUUID();
    const botMsgId = crypto.randomUUID();
    const nowUser = new Date().toISOString();
    const nowBot = new Date(Date.now() + 1).toISOString();

    db.transaction(() => {
      db.prepare(`
        INSERT INTO chat_history (id, user_id, role, message, context_fy, created_at)
        VALUES (?, ?, 'user', ?, ?, ?)
      `).run(userMsgId, userId, message, financialYear, nowUser);

      db.prepare(`
        INSERT INTO chat_history (id, user_id, role, message, context_fy, created_at)
        VALUES (?, ?, 'assistant', ?, ?, ?)
      `).run(botMsgId, userId, reply, financialYear, nowBot);
    })();

    res.json({
      userMessage: { id: userMsgId, role: 'user', message, contextFy: financialYear, createdAt: nowUser },
      assistantMessage: { id: botMsgId, role: 'assistant', message: reply, contextFy: financialYear, createdAt: nowBot },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach AI Tax Assistant right now.';
    res.status(502).json({ error: msg });
  }
});

app.delete('/api/chat/history', requireAuth, (req: Request, res: Response) => {
  db.prepare('DELETE FROM chat_history WHERE user_id = ?').run(req.user!.id);
  res.json({ success: true });
});

// Unknown API routes -> 404 JSON
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// ---------- Frontend Hosting (Vite dev middleware or dist static) ----------
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Smart Tax Planner & Optimizer running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
