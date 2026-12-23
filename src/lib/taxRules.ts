export type FinancialYearId = '2026-27' | '2025-26' | '2024-25';
export type TaxRegime = 'new' | 'old';
export type AgeCategory = 'below_60' | 'senior_60_79' | 'super_senior_80_plus';
export type EmploymentType = 'salaried_private' | 'salaried_govt' | 'self_employed' | 'pensioner';

export interface TaxSlab {
  upto: number | null; // null means Infinity
  rate: number; // e.g. 0.05 for 5%
}

export interface SurchargeBracket {
  above: number;
  rate: number;
}

export interface DeductionLimitConfig {
  section80C: number;
  section80CCD1B: number;
  section80CCD2PrivatePercent: number;
  section80CCD2GovtPercent: number;
  section80DSelfBelow60: number;
  section80DSelfSenior: number;
  section80DParentsBelow60: number;
  section80DParentsSenior: number;
  section24bSelfOccupied: number;
  section80TTA: number;
  section80TTB: number;
  standardDeductionOld: number;
  standardDeductionNew: number;
}

export interface FinancialYearRule {
  id: FinancialYearId;
  label: string;
  assessmentYearLabel: string;
  legislation: string;
  effectiveNote: string;
  sourceRef: string;
  cessRate: number;
  newRegime: {
    slabs: TaxSlab[];
    standardDeduction: number;
    rebate87ALimit: number;
    rebate87AMax: number;
    rebate87AMarginalRelief: boolean;
    surchargeBrackets: SurchargeBracket[];
    employerNpsPercentPrivate: number;
    employerNpsPercentGovt: number;
  };
  oldRegime: {
    slabsByAge: Record<AgeCategory, TaxSlab[]>;
    standardDeduction: number;
    rebate87ALimit: number;
    rebate87AMax: number;
    rebate87AMarginalRelief: boolean;
    surchargeBrackets: SurchargeBracket[];
    deductionLimits: DeductionLimitConfig;
  };
}

/**
 * Configurable Indian Income Tax Rules sourced from official
 * Income Tax Department (incometaxindia.gov.in), Finance Acts,
 * and the Income Tax Act, 2025.
 *
 * Easily update or append new Financial Years here as legislation changes.
 */
export const INDIAN_TAX_RULES: Record<FinancialYearId, FinancialYearRule> = {
  '2026-27': {
    id: '2026-27',
    label: 'FY 2026-27',
    assessmentYearLabel: 'Tax Year 2026-27 (AY 2027-28 eq.)',
    legislation: 'Income Tax Act, 2025 & Union Budget 2026',
    effectiveNote: 'Effective 1 April 2026. The Income Tax Act, 2025 replaces the 1961 Act using the unified Tax Year concept while retaining the New Tax Regime slab structure.',
    sourceRef: 'Income Tax Department of India (incometaxindia.gov.in)',
    cessRate: 0.04,
    newRegime: {
      slabs: [
        { upto: 400000, rate: 0 },
        { upto: 800000, rate: 0.05 },
        { upto: 1200000, rate: 0.10 },
        { upto: 1600000, rate: 0.15 },
        { upto: 2000000, rate: 0.20 },
        { upto: 2400000, rate: 0.25 },
        { upto: null, rate: 0.30 },
      ],
      standardDeduction: 75000,
      rebate87ALimit: 1200000,
      rebate87AMax: 60000,
      rebate87AMarginalRelief: true,
      surchargeBrackets: [
        { above: 5000000, rate: 0.10 },
        { above: 10000000, rate: 0.15 },
        { above: 20000000, rate: 0.25 },
      ],
      employerNpsPercentPrivate: 0.14,
      employerNpsPercentGovt: 0.14,
    },
    oldRegime: {
      slabsByAge: {
        below_60: [
          { upto: 250000, rate: 0 },
          { upto: 500000, rate: 0.05 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
        senior_60_79: [
          { upto: 300000, rate: 0 },
          { upto: 500000, rate: 0.05 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
        super_senior_80_plus: [
          { upto: 500000, rate: 0 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
      },
      standardDeduction: 50000,
      rebate87ALimit: 500000,
      rebate87AMax: 12500,
      rebate87AMarginalRelief: false,
      surchargeBrackets: [
        { above: 5000000, rate: 0.10 },
        { above: 10000000, rate: 0.15 },
        { above: 20000000, rate: 0.25 },
        { above: 50000000, rate: 0.37 },
      ],
      deductionLimits: {
        section80C: 150000,
        section80CCD1B: 50000,
        section80CCD2PrivatePercent: 0.10,
        section80CCD2GovtPercent: 0.14,
        section80DSelfBelow60: 25000,
        section80DSelfSenior: 50000,
        section80DParentsBelow60: 25000,
        section80DParentsSenior: 50000,
        section24bSelfOccupied: 200000,
        section80TTA: 10000,
        section80TTB: 50000,
        standardDeductionOld: 50000,
        standardDeductionNew: 75000,
      },
    },
  },
  '2025-26': {
    id: '2025-26',
    label: 'FY 2025-26',
    assessmentYearLabel: 'AY 2026-27',
    legislation: 'Income-tax Act, 1961 & Finance Act, 2025',
    effectiveNote: 'New Tax Regime provides nil tax on normal taxable income up to Rs 12,00,000 (Rs 12,75,000 for salaried employees with Rs 75,000 standard deduction) via Section 87A rebate.',
    sourceRef: 'Income Tax Department of India (incometaxindia.gov.in)',
    cessRate: 0.04,
    newRegime: {
      slabs: [
        { upto: 400000, rate: 0 },
        { upto: 800000, rate: 0.05 },
        { upto: 1200000, rate: 0.10 },
        { upto: 1600000, rate: 0.15 },
        { upto: 2000000, rate: 0.20 },
        { upto: 2400000, rate: 0.25 },
        { upto: null, rate: 0.30 },
      ],
      standardDeduction: 75000,
      rebate87ALimit: 1200000,
      rebate87AMax: 60000,
      rebate87AMarginalRelief: true,
      surchargeBrackets: [
        { above: 5000000, rate: 0.10 },
        { above: 10000000, rate: 0.15 },
        { above: 20000000, rate: 0.25 },
      ],
      employerNpsPercentPrivate: 0.14,
      employerNpsPercentGovt: 0.14,
    },
    oldRegime: {
      slabsByAge: {
        below_60: [
          { upto: 250000, rate: 0 },
          { upto: 500000, rate: 0.05 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
        senior_60_79: [
          { upto: 300000, rate: 0 },
          { upto: 500000, rate: 0.05 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
        super_senior_80_plus: [
          { upto: 500000, rate: 0 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
      },
      standardDeduction: 50000,
      rebate87ALimit: 500000,
      rebate87AMax: 12500,
      rebate87AMarginalRelief: false,
      surchargeBrackets: [
        { above: 5000000, rate: 0.10 },
        { above: 10000000, rate: 0.15 },
        { above: 20000000, rate: 0.25 },
        { above: 50000000, rate: 0.37 },
      ],
      deductionLimits: {
        section80C: 150000,
        section80CCD1B: 50000,
        section80CCD2PrivatePercent: 0.10,
        section80CCD2GovtPercent: 0.14,
        section80DSelfBelow60: 25000,
        section80DSelfSenior: 50000,
        section80DParentsBelow60: 25000,
        section80DParentsSenior: 50000,
        section24bSelfOccupied: 200000,
        section80TTA: 10000,
        section80TTB: 50000,
        standardDeductionOld: 50000,
        standardDeductionNew: 75000,
      },
    },
  },
  '2024-25': {
    id: '2024-25',
    label: 'FY 2024-25',
    assessmentYearLabel: 'AY 2025-26',
    legislation: 'Income-tax Act, 1961 & Finance (No. 2) Act, 2024',
    effectiveNote: 'New Tax Regime includes Rs 75,000 standard deduction, 14% employer NPS cap, and Section 87A rebate up to Rs 25,000 for taxable income up to Rs 7,00,000.',
    sourceRef: 'Income Tax Department of India (incometaxindia.gov.in)',
    cessRate: 0.04,
    newRegime: {
      slabs: [
        { upto: 300000, rate: 0 },
        { upto: 700000, rate: 0.05 },
        { upto: 1000000, rate: 0.10 },
        { upto: 1200000, rate: 0.15 },
        { upto: 1500000, rate: 0.20 },
        { upto: null, rate: 0.30 },
      ],
      standardDeduction: 75000,
      rebate87ALimit: 700000,
      rebate87AMax: 25000,
      rebate87AMarginalRelief: true,
      surchargeBrackets: [
        { above: 5000000, rate: 0.10 },
        { above: 10000000, rate: 0.15 },
        { above: 20000000, rate: 0.25 },
      ],
      employerNpsPercentPrivate: 0.14,
      employerNpsPercentGovt: 0.14,
    },
    oldRegime: {
      slabsByAge: {
        below_60: [
          { upto: 250000, rate: 0 },
          { upto: 500000, rate: 0.05 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
        senior_60_79: [
          { upto: 300000, rate: 0 },
          { upto: 500000, rate: 0.05 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
        super_senior_80_plus: [
          { upto: 500000, rate: 0 },
          { upto: 1000000, rate: 0.20 },
          { upto: null, rate: 0.30 },
        ],
      },
      standardDeduction: 50000,
      rebate87ALimit: 500000,
      rebate87AMax: 12500,
      rebate87AMarginalRelief: false,
      surchargeBrackets: [
        { above: 5000000, rate: 0.10 },
        { above: 10000000, rate: 0.15 },
        { above: 20000000, rate: 0.25 },
        { above: 50000000, rate: 0.37 },
      ],
      deductionLimits: {
        section80C: 150000,
        section80CCD1B: 50000,
        section80CCD2PrivatePercent: 0.10,
        section80CCD2GovtPercent: 0.14,
        section80DSelfBelow60: 25000,
        section80DSelfSenior: 50000,
        section80DParentsBelow60: 25000,
        section80DParentsSenior: 50000,
        section24bSelfOccupied: 200000,
        section80TTA: 10000,
        section80TTB: 50000,
        standardDeductionOld: 50000,
        standardDeductionNew: 75000,
      },
    },
  },
};

export const FINANCIAL_YEAR_OPTIONS: FinancialYearId[] = ['2026-27', '2025-26', '2024-25'];

export function getTaxRule(fy: FinancialYearId): FinancialYearRule {
  return INDIAN_TAX_RULES[fy] ?? INDIAN_TAX_RULES['2026-27'];
}
