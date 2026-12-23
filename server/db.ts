import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import {
  compareTaxRegimes,
  type DeductionsInput,
  type IncomeInput,
  type TaxpayerProfileInput,
} from '../src/lib/taxEngine.ts';
import type { FinancialYearId } from '../src/lib/taxRules.ts';

const configuredDbPath = process.env.SQLITE_DB_PATH?.trim() || './data/smarttax.sqlite';
const resolvedDbPath = path.resolve(process.cwd(), configuredDbPath);
const dbDir = path.dirname(resolvedDbPath);

if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(resolvedDbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      pan_masked TEXT NOT NULL DEFAULT '',
      age_category TEXT NOT NULL DEFAULT 'below_60',
      employment_type TEXT NOT NULL DEFAULT 'salaried_private',
      is_resident INTEGER NOT NULL DEFAULT 1,
      city_type TEXT NOT NULL DEFAULT 'metro',
      preferred_fy TEXT NOT NULL DEFAULT '2026-27',
      preferred_regime TEXT NOT NULL DEFAULT 'new',
      theme_preference TEXT NOT NULL DEFAULT 'light',
      avatar_url TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS income_details (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      financial_year TEXT NOT NULL,
      annual_salary REAL NOT NULL DEFAULT 0,
      basic_salary REAL NOT NULL DEFAULT 0,
      da REAL NOT NULL DEFAULT 0,
      hra_received REAL NOT NULL DEFAULT 0,
      rent_paid REAL NOT NULL DEFAULT 0,
      is_metro INTEGER NOT NULL DEFAULT 1,
      other_allowances REAL NOT NULL DEFAULT 0,
      exempt_allowances REAL NOT NULL DEFAULT 0,
      business_income REAL NOT NULL DEFAULT 0,
      rental_income REAL NOT NULL DEFAULT 0,
      municipal_taxes_paid REAL NOT NULL DEFAULT 0,
      let_out_loan_interest REAL NOT NULL DEFAULT 0,
      self_occupied_loan_interest REAL NOT NULL DEFAULT 0,
      savings_interest REAL NOT NULL DEFAULT 0,
      fd_other_interest REAL NOT NULL DEFAULT 0,
      other_income REAL NOT NULL DEFAULT 0,
      professional_tax REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, financial_year),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS deductions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      financial_year TEXT NOT NULL,
      section_80c REAL NOT NULL DEFAULT 0,
      section_80ccd_1b REAL NOT NULL DEFAULT 0,
      section_80ccd_2 REAL NOT NULL DEFAULT 0,
      section_80d_self REAL NOT NULL DEFAULT 0,
      section_80d_parents REAL NOT NULL DEFAULT 0,
      parents_are_senior INTEGER NOT NULL DEFAULT 0,
      section_80e REAL NOT NULL DEFAULT 0,
      section_80g REAL NOT NULL DEFAULT 0,
      section_80tta_ttb REAL NOT NULL DEFAULT 0,
      other_deductions REAL NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, financial_year),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tax_calculations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      financial_year TEXT NOT NULL,
      label TEXT NOT NULL,
      selected_regime TEXT NOT NULL,
      recommended_regime TEXT NOT NULL,
      gross_total_income REAL NOT NULL,
      old_taxable_income REAL NOT NULL,
      new_taxable_income REAL NOT NULL,
      old_tax_liability REAL NOT NULL,
      new_tax_liability REAL NOT NULL,
      estimated_savings REAL NOT NULL,
      snapshot_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tax_reports (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      calculation_id TEXT,
      financial_year TEXT NOT NULL,
      report_title TEXT NOT NULL,
      report_type TEXT NOT NULL DEFAULT 'comprehensive',
      summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (calculation_id) REFERENCES tax_calculations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS chat_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      message TEXT NOT NULL,
      context_fy TEXT NOT NULL DEFAULT '2026-27',
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_calc_user ON tax_calculations(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_reports_user ON tax_reports(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_chat_user ON chat_history(user_id, created_at);
  `);

  seedSampleDemoAccount();
}

export const DEMO_USER_EMAIL = 'arjun.mehta@sampletax.in';

function seedSampleDemoAccount(): void {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_USER_EMAIL) as { id: string } | undefined;
  if (existing) return;

  const userId = 'demo-taxpayer-001';
  const now = new Date().toISOString();
  // Sample non-admin read/write sandbox user; password is never exposed in API responses
  const randomInitPassword = crypto.randomBytes(24).toString('base64url');
  const { hash, salt } = hashPassword(randomInitPassword);

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO users (id, email, password_hash, password_salt, role, created_at)
      VALUES (?, ?, ?, ?, 'user', ?)
    `).run(userId, DEMO_USER_EMAIL, hash, salt, now);

    db.prepare(`
      INSERT INTO user_profiles (
        user_id, full_name, pan_masked, age_category, employment_type,
        is_resident, city_type, preferred_fy, preferred_regime,
        theme_preference, avatar_url, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      'Arjun Mehta',
      'ABCDE****F',
      'below_60',
      'salaried_private',
      1,
      'metro',
      '2026-27',
      'new',
      'light',
      '/src/assets/images/avatar_demo_taxpayer_1798003331071.jpg',
      now
    );

    const sampleIncome2627: IncomeInput = {
      annualSalary: 1450000,
      basicSalary: 780000,
      da: 0,
      hraReceived: 390000,
      rentPaid: 360000,
      isMetro: true,
      otherAllowances: 180000,
      exemptAllowances: 24000,
      businessIncome: 0,
      rentalIncome: 180000,
      municipalTaxesPaid: 12000,
      letOutLoanInterest: 65000,
      selfOccupiedLoanInterest: 165000,
      savingsInterest: 18500,
      fdOtherInterest: 42000,
      otherIncome: 15000,
      professionalTax: 2500,
    };

    const sampleDeductions2627: DeductionsInput = {
      section80C: 118000,
      section80CCD1B: 30000,
      section80CCD2: 52000,
      section80DSelf: 22000,
      section80DParents: 34000,
      parentsAreSenior: true,
      section80E: 0,
      section80G: 10000,
      section80TTATTB: 10000,
      otherDeductions: 0,
    };

    const upsertIncome = db.prepare(`
      INSERT INTO income_details (
        id, user_id, financial_year, annual_salary, basic_salary, da,
        hra_received, rent_paid, is_metro, other_allowances, exempt_allowances,
        business_income, rental_income, municipal_taxes_paid, let_out_loan_interest,
        self_occupied_loan_interest, savings_interest, fd_other_interest,
        other_income, professional_tax, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const upsertDeduction = db.prepare(`
      INSERT INTO deductions (
        id, user_id, financial_year, section_80c, section_80ccd_1b, section_80ccd_2,
        section_80d_self, section_80d_parents, parents_are_senior, section_80e,
        section_80g, section_80tta_ttb, other_deductions, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const profileInput: TaxpayerProfileInput = {
      ageCategory: 'below_60',
      employmentType: 'salaried_private',
      isResident: true,
    };

    const years: FinancialYearId[] = ['2026-27', '2025-26', '2024-25'];
    for (const fy of years) {
      const factor = fy === '2026-27' ? 1 : fy === '2025-26' ? 0.92 : 0.84;
      const inc: IncomeInput = {
        ...sampleIncome2627,
        annualSalary: Math.round(sampleIncome2627.annualSalary * factor),
        basicSalary: Math.round(sampleIncome2627.basicSalary * factor),
        hraReceived: Math.round(sampleIncome2627.hraReceived * factor),
        otherAllowances: Math.round(sampleIncome2627.otherAllowances * factor),
      };

      upsertIncome.run(
        `inc-${userId}-${fy}`,
        userId,
        fy,
        inc.annualSalary,
        inc.basicSalary,
        inc.da,
        inc.hraReceived,
        inc.rentPaid,
        inc.isMetro ? 1 : 0,
        inc.otherAllowances,
        inc.exemptAllowances,
        inc.businessIncome,
        inc.rentalIncome,
        inc.municipalTaxesPaid,
        inc.letOutLoanInterest,
        inc.selfOccupiedLoanInterest,
        inc.savingsInterest,
        inc.fdOtherInterest,
        inc.otherIncome,
        inc.professionalTax,
        now
      );

      upsertDeduction.run(
        `ded-${userId}-${fy}`,
        userId,
        fy,
        sampleDeductions2627.section80C,
        sampleDeductions2627.section80CCD1B,
        sampleDeductions2627.section80CCD2,
        sampleDeductions2627.section80DSelf,
        sampleDeductions2627.section80DParents,
        sampleDeductions2627.parentsAreSenior ? 1 : 0,
        sampleDeductions2627.section80E,
        sampleDeductions2627.section80G,
        sampleDeductions2627.section80TTATTB,
        sampleDeductions2627.otherDeductions,
        now
      );

      const comp = compareTaxRegimes(fy, inc, sampleDeductions2627, profileInput);
      const calcId = `calc-sample-${fy}`;
      db.prepare(`
        INSERT INTO tax_calculations (
          id, user_id, financial_year, label, selected_regime, recommended_regime,
          gross_total_income, old_taxable_income, new_taxable_income,
          old_tax_liability, new_tax_liability, estimated_savings, snapshot_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        calcId,
        userId,
        fy,
        `Annual Estimate (${fy})`,
        comp.recommendedRegime,
        comp.recommendedRegime,
        comp.newRegime.grossTotalIncome,
        comp.oldRegime.taxableIncome,
        comp.newRegime.taxableIncome,
        comp.oldRegime.totalTax,
        comp.newRegime.totalTax,
        comp.annualSavings,
        JSON.stringify(comp),
        now
      );

      if (fy === '2026-27') {
        db.prepare(`
          INSERT INTO tax_reports (
            id, user_id, calculation_id, financial_year, report_title, report_type, summary_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `rep-sample-2026-27`,
          userId,
          calcId,
          fy,
          `Comprehensive Tax Summary — FY 2026-27`,
          'comprehensive',
          JSON.stringify(comp),
          now
        );
      }
    }

    db.prepare(`
      INSERT INTO chat_history (id, user_id, role, message, context_fy, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      `chat-welcome-001`,
      userId,
      'assistant',
      `Welcome, Arjun! I have loaded your sample FY 2026-27 income profile (gross salary plus rental and interest income) along with your claimed deductions.\n\nAsk me anything about comparing the Old and New Tax Regimes, claiming unused Section 80C / 80CCD(2) / 80D headroom, or planning tax-efficient investments.\n\n*Disclaimer: Guidance is for educational tax planning only and does not constitute certified legal or Chartered Accountant advice.*`,
      '2026-27',
      now
    );
  });

  tx();
}

export function createUserWorkspaceDefaults(userId: string, fullName: string, preferredFy: FinancialYearId = '2026-27'): void {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO user_profiles (
      user_id, full_name, pan_masked, age_category, employment_type,
      is_resident, city_type, preferred_fy, preferred_regime,
      theme_preference, avatar_url, updated_at
    ) VALUES (?, ?, '', 'below_60', 'salaried_private', 1, 'metro', ?, 'new', 'light', '', ?)
  `).run(userId, fullName, preferredFy, now);

  const years: FinancialYearId[] = ['2026-27', '2025-26', '2024-25'];
  const insInc = db.prepare(`
    INSERT OR IGNORE INTO income_details (id, user_id, financial_year, updated_at)
    VALUES (?, ?, ?, ?)
  `);
  const insDed = db.prepare(`
    INSERT OR IGNORE INTO deductions (id, user_id, financial_year, updated_at)
    VALUES (?, ?, ?, ?)
  `);
  for (const fy of years) {
    insInc.run(`inc-${userId}-${fy}`, userId, fy, now);
    insDed.run(`ded-${userId}-${fy}`, userId, fy, now);
  }
}

export function cleanupExpiredSessions(): void {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
}
