import {
  getTaxRule,
  type AgeCategory,
  type EmploymentType,
  type FinancialYearId,
  type SurchargeBracket,
  type TaxRegime,
  type TaxSlab,
} from './taxRules.ts';

export interface IncomeInput {
  annualSalary: number;
  basicSalary: number;
  da: number;
  hraReceived: number;
  rentPaid: number;
  isMetro: boolean;
  otherAllowances: number;
  exemptAllowances: number;
  businessIncome: number;
  rentalIncome: number;
  municipalTaxesPaid: number;
  letOutLoanInterest: number;
  selfOccupiedLoanInterest: number;
  savingsInterest: number;
  fdOtherInterest: number;
  otherIncome: number;
  professionalTax: number;
}

export interface DeductionsInput {
  section80C: number;
  section80CCD1B: number;
  section80CCD2: number;
  section80DSelf: number;
  section80DParents: number;
  parentsAreSenior: boolean;
  section80E: number;
  section80G: number;
  section80TTATTB: number;
  otherDeductions: number;
}

export interface TaxpayerProfileInput {
  ageCategory: AgeCategory;
  employmentType: EmploymentType;
  isResident: boolean;
}

export interface SlabBreakupRow {
  label: string;
  rangeMin: number;
  rangeMax: number | null;
  ratePercent: number;
  taxableAmount: number;
  taxAmount: number;
}

export interface DeductionItem {
  code: string;
  title: string;
  claimed: number;
  eligible: number;
  maxLimit: number | null;
  allowedInNew: boolean;
  allowedInOld: boolean;
  note: string;
}

export interface RegimeComputation {
  regime: TaxRegime;
  grossIncomeBeforeExemptions: number;
  grossSalary: number;
  hraExemption: number;
  otherExemptAllowances: number;
  standardDeduction: number;
  professionalTaxDeduction: number;
  netSalaryIncome: number;
  businessIncome: number;
  netHousePropertyIncome: number;
  letOutStandardDeduction: number;
  selfOccupiedInterestDeduction: number;
  interestAndOtherIncome: number;
  grossTotalIncome: number;
  totalChapterVIADeductions: number;
  taxableIncomeRaw: number;
  taxableIncome: number; // Rounded u/s 288A
  slabBreakup: SlabBreakupRow[];
  baseTax: number;
  rebate87A: number;
  marginalRelief87A: number;
  taxAfterRebate: number;
  surchargeRatePercent: number;
  surchargeBeforeRelief: number;
  surchargeMarginalRelief: number;
  surcharge: number;
  healthEducationCess: number;
  totalTaxRaw: number;
  totalTax: number; // Rounded u/s 288B
  effectiveTaxRatePercent: number;
  marginalTaxRatePercent: number;
  monthlyTaxEstimate: number;
  annualTakeHomeEstimate: number;
  deductionItems: DeductionItem[];
}

export interface OptimizationOpportunity {
  id: string;
  section: string;
  title: string;
  regimeScope: 'Old Regime Only' | 'Both Regimes' | 'New & Old (Higher Cap in New)';
  currentAmount: number;
  maxEligibleAmount: number;
  unusedHeadroom: number;
  estimatedTaxSavingsOld: number;
  estimatedTaxSavingsNew: number;
  bestSavingsAmount: number;
  recommendedAction: string;
  eligibilityNote: string;
  applyField?: {
    target: 'deduction' | 'income';
    field: keyof DeductionsInput | keyof IncomeInput;
    suggestedValue: number;
  };
}

export interface FullTaxComparison {
  financialYear: FinancialYearId;
  assessmentYearLabel: string;
  legislation: string;
  profile: TaxpayerProfileInput;
  income: IncomeInput;
  deductions: DeductionsInput;
  oldRegime: RegimeComputation;
  newRegime: RegimeComputation;
  recommendedRegime: TaxRegime;
  annualSavings: number;
  monthlySavings: number;
  breakEvenDeductionsForOld: number | null;
  explanation: string;
  opportunities: OptimizationOpportunity[];
}

export const DEFAULT_INCOME_INPUT: IncomeInput = {
  annualSalary: 0,
  basicSalary: 0,
  da: 0,
  hraReceived: 0,
  rentPaid: 0,
  isMetro: true,
  otherAllowances: 0,
  exemptAllowances: 0,
  businessIncome: 0,
  rentalIncome: 0,
  municipalTaxesPaid: 0,
  letOutLoanInterest: 0,
  selfOccupiedLoanInterest: 0,
  savingsInterest: 0,
  fdOtherInterest: 0,
  otherIncome: 0,
  professionalTax: 0,
};

export const DEFAULT_DEDUCTIONS_INPUT: DeductionsInput = {
  section80C: 0,
  section80CCD1B: 0,
  section80CCD2: 0,
  section80DSelf: 0,
  section80DParents: 0,
  parentsAreSenior: false,
  section80E: 0,
  section80G: 0,
  section80TTATTB: 0,
  otherDeductions: 0,
};

function num(v: number | undefined | null): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return 0;
  return Math.max(0, v);
}

/** Round to nearest multiple of 10 per Section 288A / 288B */
function roundToNearest10(value: number): number {
  if (value <= 0) return 0;
  return Math.round(value / 10) * 10;
}

/** Format slab range cleanly for display */
function formatSlabLabel(min: number, max: number | null): string {
  const fmt = (n: number) => `₹${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`;
  if (max === null) return `Above ${fmt(min)}`;
  if (min === 0) return `Up to ${fmt(max)}`;
  return `${fmt(min)} – ${fmt(max)}`;
}

/** Compute slab tax + detailed breakup */
function computeSlabTax(taxableIncome: number, slabs: TaxSlab[]): { baseTax: number; breakup: SlabBreakupRow[]; marginalRate: number } {
  let prev = 0;
  let total = 0;
  let marginalRate = 0;
  const breakup: SlabBreakupRow[] = [];

  for (const slab of slabs) {
    const upper = slab.upto === null ? Infinity : slab.upto;
    const width = Math.max(0, Math.min(taxableIncome, upper) - prev);
    const taxAmount = width * slab.rate;
    total += taxAmount;
    if (taxableIncome > prev) {
      marginalRate = slab.rate;
    }
    breakup.push({
      label: formatSlabLabel(prev, slab.upto),
      rangeMin: prev,
      rangeMax: slab.upto,
      ratePercent: Math.round(slab.rate * 100),
      taxableAmount: width,
      taxAmount,
    });
    if (slab.upto === null) break;
    prev = slab.upto;
  }

  return { baseTax: total, breakup, marginalRate };
}

/** Compute surcharge with marginal relief across thresholds */
function computeSurcharge(
  taxableIncome: number,
  taxAfterRebate: number,
  slabs: TaxSlab[],
  brackets: SurchargeBracket[]
): { ratePercent: number; surchargeBeforeRelief: number; marginalRelief: number; finalSurcharge: number } {
  if (taxAfterRebate <= 0) {
    return { ratePercent: 0, surchargeBeforeRelief: 0, marginalRelief: 0, finalSurcharge: 0 };
  }

  let appliedRate = 0;
  let threshold = 0;
  let prevRate = 0;

  for (const b of brackets) {
    if (taxableIncome > b.above) {
      prevRate = appliedRate;
      appliedRate = b.rate;
      threshold = b.above;
    }
  }

  if (appliedRate === 0) {
    return { ratePercent: 0, surchargeBeforeRelief: 0, marginalRelief: 0, finalSurcharge: 0 };
  }

  const surchargeBeforeRelief = taxAfterRebate * appliedRate;
  const taxAtThreshold = computeSlabTax(threshold, slabs).baseTax * (1 + prevRate);
  const excessIncome = taxableIncome - threshold;
  const maxTotalTaxAllowed = taxAtThreshold + excessIncome;
  const actualTotal = taxAfterRebate + surchargeBeforeRelief;

  const marginalRelief = actualTotal > maxTotalTaxAllowed ? actualTotal - maxTotalTaxAllowed : 0;
  const finalSurcharge = Math.max(0, surchargeBeforeRelief - marginalRelief);

  return {
    ratePercent: Math.round(appliedRate * 100),
    surchargeBeforeRelief,
    marginalRelief,
    finalSurcharge,
  };
}

/** Section 10(13A) HRA exemption calculation */
export function calculateHraExemption(income: IncomeInput): number {
  const hraReceived = num(income.hraReceived);
  const rentPaid = num(income.rentPaid);
  if (hraReceived <= 0 || rentPaid <= 0) return 0;

  // Use basic + DA if provided; otherwise estimate 50% of annual salary for preview clarity
  const basicPlusDa = num(income.basicSalary) + num(income.da) > 0
    ? num(income.basicSalary) + num(income.da)
    : num(income.annualSalary) * 0.5;

  if (basicPlusDa <= 0) return 0;

  const cond1 = hraReceived;
  const cond2 = Math.max(0, rentPaid - basicPlusDa * 0.10);
  const cond3 = basicPlusDa * (income.isMetro ? 0.50 : 0.40);
  return Math.max(0, Math.min(cond1, cond2, cond3));
}

export function getEffectiveBasicPlusDa(income: IncomeInput): number {
  const explicit = num(income.basicSalary) + num(income.da);
  return explicit > 0 ? explicit : num(income.annualSalary) * 0.5;
}

export function computeSingleRegime(
  fy: FinancialYearId,
  regime: TaxRegime,
  income: IncomeInput,
  deductions: DeductionsInput,
  profile: TaxpayerProfileInput
): RegimeComputation {
  const rule = getTaxRule(fy);
  const isSalariedOrPensioner = profile.employmentType !== 'self_employed';

  const salaryTotal =
    num(income.annualSalary) +
    num(income.hraReceived) +
    num(income.otherAllowances);

  const grossIncomeBeforeExemptions =
    salaryTotal +
    num(income.businessIncome) +
    num(income.rentalIncome) +
    num(income.savingsInterest) +
    num(income.fdOtherInterest) +
    num(income.otherIncome);

  const isOld = regime === 'old';
  const slabs = isOld ? rule.oldRegime.slabsByAge[profile.ageCategory] : rule.newRegime.slabs;
  const limits = rule.oldRegime.deductionLimits;

  // Exemptions on Salary
  const hraExemption = isOld && isSalariedOrPensioner ? calculateHraExemption(income) : 0;
  const otherExemptAllowances = isOld && isSalariedOrPensioner
    ? Math.min(num(income.exemptAllowances), num(income.otherAllowances))
    : 0;
  const stdDeductionCap = isOld ? rule.oldRegime.standardDeduction : rule.newRegime.standardDeduction;
  const salaryAfterExemptions = Math.max(0, salaryTotal - hraExemption - otherExemptAllowances);
  const standardDeduction = isSalariedOrPensioner && salaryAfterExemptions > 0
    ? Math.min(stdDeductionCap, salaryAfterExemptions)
    : 0;
  const professionalTaxDeduction = isOld && isSalariedOrPensioner
    ? Math.min(2500, num(income.professionalTax))
    : 0;
  const netSalaryIncome = Math.max(0, salaryAfterExemptions - standardDeduction - professionalTaxDeduction);

  // House Property Income
  const nav = Math.max(0, num(income.rentalIncome) - num(income.municipalTaxesPaid));
  const letOutStandardDeduction = nav * 0.30;
  const letOutNet = nav - letOutStandardDeduction - num(income.letOutLoanInterest);

  // Section 24(b) self-occupied interest loss (only Old Regime allows set-off up to ₹2,00,000)
  const selfOccupiedInterestDeduction = isOld
    ? Math.min(limits.section24bSelfOccupied, num(income.selfOccupiedLoanInterest))
    : 0;

  // Note: Under New Regime, let-out house property loss cannot be set off against other heads of income.
  const combinedHouseProperty = isOld
    ? letOutNet - selfOccupiedInterestDeduction
    : Math.max(0, letOutNet);

  // Cap loss from house property set-off against other heads at ₹2,00,000 under Old Regime
  const effectiveHousePropertyIncome = isOld
    ? Math.max(-200000, combinedHouseProperty)
    : combinedHouseProperty;

  const businessIncome = num(income.businessIncome);
  const interestAndOtherIncome =
    num(income.savingsInterest) + num(income.fdOtherInterest) + num(income.otherIncome);

  const grossTotalIncome = Math.max(
    0,
    netSalaryIncome + businessIncome + effectiveHousePropertyIncome + interestAndOtherIncome
  );

  // Chapter VI-A Deductions
  const basicPlusDa = getEffectiveBasicPlusDa(income);
  const isGovt = profile.employmentType === 'salaried_govt';

  const nps2CapPercent = isOld
    ? (isGovt ? limits.section80CCD2GovtPercent : limits.section80CCD2PrivatePercent)
    : (isGovt ? rule.newRegime.employerNpsPercentGovt : rule.newRegime.employerNpsPercentPrivate);
  const max80CCD2 = isSalariedOrPensioner ? Math.round(basicPlusDa * nps2CapPercent) : 0;

  const max80DSelf = profile.ageCategory === 'below_60'
    ? limits.section80DSelfBelow60
    : limits.section80DSelfSenior;
  const max80DParents = deductions.parentsAreSenior
    ? limits.section80DParentsSenior
    : limits.section80DParentsBelow60;

  const isSenior = profile.ageCategory !== 'below_60';
  const maxTTATTB = isSenior ? limits.section80TTB : limits.section80TTA;
  const interestBaseForTTA = isSenior
    ? num(income.savingsInterest) + num(income.fdOtherInterest)
    : num(income.savingsInterest);
  const autoOrEnteredTTA = num(deductions.section80TTATTB) > 0
    ? num(deductions.section80TTATTB)
    : interestBaseForTTA;

  const eligible80C = isOld ? Math.min(limits.section80C, num(deductions.section80C)) : 0;
  const eligible80CCD1B = isOld ? Math.min(limits.section80CCD1B, num(deductions.section80CCD1B)) : 0;
  const eligible80CCD2 = Math.min(max80CCD2, num(deductions.section80CCD2));
  const eligible80DSelf = isOld ? Math.min(max80DSelf, num(deductions.section80DSelf)) : 0;
  const eligible80DParents = isOld ? Math.min(max80DParents, num(deductions.section80DParents)) : 0;
  const eligible80E = isOld ? num(deductions.section80E) : 0;
  const eligible80G = isOld ? num(deductions.section80G) : 0;
  const eligibleTTATTB = isOld ? Math.min(maxTTATTB, Math.min(interestBaseForTTA, autoOrEnteredTTA)) : 0;
  const eligibleOther = isOld ? num(deductions.otherDeductions) : 0;

  const deductionItems: DeductionItem[] = [
    {
      code: '80C',
      title: 'EPF, PPF, ELSS, LIC & Tuition Fees',
      claimed: num(deductions.section80C),
      eligible: eligible80C,
      maxLimit: limits.section80C,
      allowedInNew: false,
      allowedInOld: true,
      note: 'Combined limit ₹1.5L under Section 80C/80CCC/80CCD(1)',
    },
    {
      code: '80CCD(1B)',
      title: 'Additional NPS Self Contribution',
      claimed: num(deductions.section80CCD1B),
      eligible: eligible80CCD1B,
      maxLimit: limits.section80CCD1B,
      allowedInNew: false,
      allowedInOld: true,
      note: 'Over and above the ₹1.5L Section 80C ceiling',
    },
    {
      code: '80CCD(2)',
      title: 'Employer NPS Contribution',
      claimed: num(deductions.section80CCD2),
      eligible: eligible80CCD2,
      maxLimit: max80CCD2,
      allowedInNew: true,
      allowedInOld: true,
      note: isOld
        ? `Capped at ${Math.round(nps2CapPercent * 100)}% of Basic + DA under Old Regime`
        : `Enhanced ${Math.round(nps2CapPercent * 100)}% of Basic + DA cap under New Regime`,
    },
    {
      code: '80D',
      title: 'Health Insurance (Self & Parents)',
      claimed: num(deductions.section80DSelf) + num(deductions.section80DParents),
      eligible: eligible80DSelf + eligible80DParents,
      maxLimit: max80DSelf + max80DParents,
      allowedInNew: false,
      allowedInOld: true,
      note: `Self cap ₹${max80DSelf.toLocaleString('en-IN')} + Parents cap ₹${max80DParents.toLocaleString('en-IN')}`,
    },
    {
      code: '24(b)',
      title: 'Home Loan Interest (Self-Occupied)',
      claimed: num(income.selfOccupiedLoanInterest),
      eligible: selfOccupiedInterestDeduction,
      maxLimit: limits.section24bSelfOccupied,
      allowedInNew: false,
      allowedInOld: true,
      note: 'Up to ₹2L for self-occupied residential property',
    },
    {
      code: '80E',
      title: 'Education Loan Interest',
      claimed: num(deductions.section80E),
      eligible: eligible80E,
      maxLimit: null,
      allowedInNew: false,
      allowedInOld: true,
      note: 'No upper limit on interest paid for up to 8 assessment years',
    },
    {
      code: '80G',
      title: 'Eligible Charitable Donations',
      claimed: num(deductions.section80G),
      eligible: eligible80G,
      maxLimit: null,
      allowedInNew: false,
      allowedInOld: true,
      note: 'Enter qualifying deductible portion (50% or 100% as applicable)',
    },
    {
      code: isSenior ? '80TTB' : '80TTA',
      title: isSenior ? 'Senior Deposit Interest Deduction' : 'Savings Account Interest',
      claimed: autoOrEnteredTTA,
      eligible: eligibleTTATTB,
      maxLimit: maxTTATTB,
      allowedInNew: false,
      allowedInOld: true,
      note: isSenior ? 'Bank/post office FD + savings up to ₹50,000' : 'Savings account interest up to ₹10,000',
    },
  ];

  if (eligibleOther > 0 || num(deductions.otherDeductions) > 0) {
    deductionItems.push({
      code: 'Other',
      title: 'Other Chapter VI-A Deductions',
      claimed: num(deductions.otherDeductions),
      eligible: eligibleOther,
      maxLimit: null,
      allowedInNew: false,
      allowedInOld: true,
      note: 'e.g. Section 80DD, 80DDB, 80U, 80GGC where applicable',
    });
  }

  const totalChapterVIADeductions =
    eligible80C +
    eligible80CCD1B +
    eligible80CCD2 +
    eligible80DSelf +
    eligible80DParents +
    eligible80E +
    eligible80G +
    eligibleTTATTB +
    eligibleOther;

  const taxableIncomeRaw = Math.max(0, grossTotalIncome - totalChapterVIADeductions);
  const taxableIncome = roundToNearest10(taxableIncomeRaw);

  const { baseTax, breakup, marginalRate } = computeSlabTax(taxableIncome, slabs);

  // Section 87A Rebate & Marginal Relief (Resident individuals only)
  const rebateLimit = isOld ? rule.oldRegime.rebate87ALimit : rule.newRegime.rebate87ALimit;
  const rebateMax = isOld ? rule.oldRegime.rebate87AMax : rule.newRegime.rebate87AMax;
  const hasRebateMarginalRelief = isOld
    ? rule.oldRegime.rebate87AMarginalRelief
    : rule.newRegime.rebate87AMarginalRelief;

  let rebate87A = 0;
  let marginalRelief87A = 0;

  if (profile.isResident) {
    if (taxableIncome <= rebateLimit) {
      rebate87A = Math.min(baseTax, rebateMax);
    } else if (hasRebateMarginalRelief) {
      const incomeAboveLimit = taxableIncome - rebateLimit;
      if (baseTax > incomeAboveLimit) {
        marginalRelief87A = baseTax - incomeAboveLimit;
      }
    }
  }

  const taxAfterRebate = Math.max(0, baseTax - rebate87A - marginalRelief87A);

  const surchargeBrackets = isOld
    ? rule.oldRegime.surchargeBrackets
    : rule.newRegime.surchargeBrackets;
  const surchargeInfo = computeSurcharge(taxableIncome, taxAfterRebate, slabs, surchargeBrackets);

  const taxPlusSurcharge = taxAfterRebate + surchargeInfo.finalSurcharge;
  const healthEducationCess = taxPlusSurcharge * rule.cessRate;
  const totalTaxRaw = taxPlusSurcharge + healthEducationCess;
  const totalTax = roundToNearest10(totalTaxRaw);

  const effectiveTaxRatePercent =
    grossIncomeBeforeExemptions > 0
      ? Number(((totalTax / grossIncomeBeforeExemptions) * 100).toFixed(2))
      : 0;

  const monthlyTaxEstimate = Math.round(totalTax / 12);
  const annualTakeHomeEstimate = Math.max(0, grossIncomeBeforeExemptions - totalTax);

  return {
    regime,
    grossIncomeBeforeExemptions,
    grossSalary: salaryTotal,
    hraExemption,
    otherExemptAllowances,
    standardDeduction,
    professionalTaxDeduction,
    netSalaryIncome,
    businessIncome,
    netHousePropertyIncome: effectiveHousePropertyIncome,
    letOutStandardDeduction,
    selfOccupiedInterestDeduction,
    interestAndOtherIncome,
    grossTotalIncome,
    totalChapterVIADeductions,
    taxableIncomeRaw,
    taxableIncome,
    slabBreakup: breakup,
    baseTax,
    rebate87A,
    marginalRelief87A,
    taxAfterRebate,
    surchargeRatePercent: surchargeInfo.ratePercent,
    surchargeBeforeRelief: surchargeInfo.surchargeBeforeRelief,
    surchargeMarginalRelief: surchargeInfo.marginalRelief,
    surcharge: surchargeInfo.finalSurcharge,
    healthEducationCess,
    totalTaxRaw,
    totalTax,
    effectiveTaxRatePercent,
    marginalTaxRatePercent: Math.round(marginalRate * 100),
    monthlyTaxEstimate,
    annualTakeHomeEstimate,
    deductionItems,
  };
}

/** Calculate exact extra deductions needed under Old Regime to match New Regime tax */
function calculateBreakEvenDeductions(
  fy: FinancialYearId,
  income: IncomeInput,
  deductions: DeductionsInput,
  profile: TaxpayerProfileInput,
  oldTax: number,
  newTax: number
): number | null {
  if (oldTax <= newTax) return 0;
  // Binary search additional Section 80E/other deductions under Old Regime
  let low = 0;
  let high = Math.max(500000, income.annualSalary + income.businessIncome + income.otherIncome);
  let best: number | null = null;

  for (let i = 0; i < 32; i++) {
    const mid = Math.round((low + high) / 2);
    const trial = computeSingleRegime(
      fy,
      'old',
      income,
      { ...deductions, otherDeductions: num(deductions.otherDeductions) + mid },
      profile
    );
    if (trial.totalTax <= newTax) {
      best = mid;
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }
  return best;
}

function buildOpportunities(
  fy: FinancialYearId,
  income: IncomeInput,
  deductions: DeductionsInput,
  profile: TaxpayerProfileInput,
  oldRes: RegimeComputation,
  newRes: RegimeComputation
): OptimizationOpportunity[] {
  const rule = getTaxRule(fy);
  const limits = rule.oldRegime.deductionLimits;
  const isSalaried = profile.employmentType !== 'self_employed';
  const basicPlusDa = getEffectiveBasicPlusDa(income);
  const opportunities: OptimizationOpportunity[] = [];

  const testOldSaving = (patchD: Partial<DeductionsInput>, patchI?: Partial<IncomeInput>) => {
    const next = computeSingleRegime(
      fy,
      'old',
      patchI ? { ...income, ...patchI } : income,
      { ...deductions, ...patchD },
      profile
    );
    return Math.max(0, oldRes.totalTax - next.totalTax);
  };

  const testNewSaving = (patchD: Partial<DeductionsInput>) => {
    const next = computeSingleRegime(fy, 'new', income, { ...deductions, ...patchD }, profile);
    return Math.max(0, newRes.totalTax - next.totalTax);
  };

  // 1. Section 80CCD(2) - Works in BOTH regimes!
  if (isSalaried && basicPlusDa > 0) {
    const maxNew80CCD2 = Math.round(basicPlusDa * rule.newRegime.employerNpsPercentPrivate);
    const unused = Math.max(0, maxNew80CCD2 - num(deductions.section80CCD2));
    if (unused > 0) {
      const saveNew = testNewSaving({ section80CCD2: maxNew80CCD2 });
      const maxOld80CCD2 = Math.round(
        basicPlusDa *
          (profile.employmentType === 'salaried_govt'
            ? limits.section80CCD2GovtPercent
            : limits.section80CCD2PrivatePercent)
      );
      const saveOld = testOldSaving({ section80CCD2: Math.max(num(deductions.section80CCD2), maxOld80CCD2) });
      opportunities.push({
        id: 'sec-80ccd2',
        section: 'Section 80CCD(2)',
        title: 'Employer NPS Contribution',
        regimeScope: 'New & Old (Higher Cap in New)',
        currentAmount: num(deductions.section80CCD2),
        maxEligibleAmount: maxNew80CCD2,
        unusedHeadroom: unused,
        estimatedTaxSavingsOld: saveOld,
        estimatedTaxSavingsNew: saveNew,
        bestSavingsAmount: Math.max(saveNew, saveOld),
        recommendedAction: `Ask HR to structure up to ₹${unused.toLocaleString('en-IN')} additional employer NPS contribution (up to 14% of Basic + DA in New Regime).`,
        eligibilityNote: 'Available to salaried employees under both New and Old Tax Regimes. Unlike 80C, this deduction stays valid under the default New Regime.',
        applyField: { target: 'deduction', field: 'section80CCD2', suggestedValue: maxNew80CCD2 },
      });
    }
  }

  // 2. Section 80C
  const unused80C = Math.max(0, limits.section80C - num(deductions.section80C));
  if (unused80C > 0) {
    const saveOld = testOldSaving({ section80C: limits.section80C });
    opportunities.push({
      id: 'sec-80c',
      section: 'Section 80C',
      title: 'ELSS, PPF, EPF & Tax-Saving Instruments',
      regimeScope: 'Old Regime Only',
      currentAmount: num(deductions.section80C),
      maxEligibleAmount: limits.section80C,
      unusedHeadroom: unused80C,
      estimatedTaxSavingsOld: saveOld,
      estimatedTaxSavingsNew: 0,
      bestSavingsAmount: saveOld,
      recommendedAction: `Invest up to ₹${unused80C.toLocaleString('en-IN')} more in EPF, PPF, ELSS mutual funds, 5-year tax-saver FDs, or life insurance.`,
      eligibilityNote: 'Combined annual cap of ₹1,50,000 applies only when opting for the Old Tax Regime.',
      applyField: { target: 'deduction', field: 'section80C', suggestedValue: limits.section80C },
    });
  }

  // 3. Section 80CCD(1B)
  const unused1B = Math.max(0, limits.section80CCD1B - num(deductions.section80CCD1B));
  if (unused1B > 0) {
    const saveOld = testOldSaving({ section80CCD1B: limits.section80CCD1B });
    opportunities.push({
      id: 'sec-80ccd1b',
      section: 'Section 80CCD(1B)',
      title: 'Voluntary Self NPS Contribution',
      regimeScope: 'Old Regime Only',
      currentAmount: num(deductions.section80CCD1B),
      maxEligibleAmount: limits.section80CCD1B,
      unusedHeadroom: unused1B,
      estimatedTaxSavingsOld: saveOld,
      estimatedTaxSavingsNew: 0,
      bestSavingsAmount: saveOld,
      recommendedAction: `Contribute ₹${unused1B.toLocaleString('en-IN')} to NPS Tier-I account for retirement wealth and an extra deduction beyond Section 80C.`,
      eligibilityNote: 'Exclusive ₹50,000 deduction above the ₹1.5L Section 80C limit. Valid only under Old Tax Regime.',
      applyField: { target: 'deduction', field: 'section80CCD1B', suggestedValue: limits.section80CCD1B },
    });
  }

  // 4. Section 80D (Self & Family)
  const maxSelf80D = profile.ageCategory === 'below_60'
    ? limits.section80DSelfBelow60
    : limits.section80DSelfSenior;
  const unusedSelf80D = Math.max(0, maxSelf80D - num(deductions.section80DSelf));
  if (unusedSelf80D > 0) {
    const saveOld = testOldSaving({ section80DSelf: maxSelf80D });
    opportunities.push({
      id: 'sec-80d-self',
      section: 'Section 80D (Self)',
      title: 'Health Insurance — Self, Spouse & Children',
      regimeScope: 'Old Regime Only',
      currentAmount: num(deductions.section80DSelf),
      maxEligibleAmount: maxSelf80D,
      unusedHeadroom: unusedSelf80D,
      estimatedTaxSavingsOld: saveOld,
      estimatedTaxSavingsNew: 0,
      bestSavingsAmount: saveOld,
      recommendedAction: `Claim up to ₹${unusedSelf80D.toLocaleString('en-IN')} more via comprehensive health insurance premiums (includes ₹5,000 preventive health check-up).`,
      eligibilityNote: `Limit is ₹${maxSelf80D.toLocaleString('en-IN')} based on your selected age bracket. Available only under Old Tax Regime.`,
      applyField: { target: 'deduction', field: 'section80DSelf', suggestedValue: maxSelf80D },
    });
  }

  // 5. Section 80D (Parents)
  const maxParents80D = deductions.parentsAreSenior
    ? limits.section80DParentsSenior
    : limits.section80DParentsBelow60;
  const unusedParents80D = Math.max(0, maxParents80D - num(deductions.section80DParents));
  if (unusedParents80D > 0) {
    const saveOld = testOldSaving({ section80DParents: maxParents80D });
    opportunities.push({
      id: 'sec-80d-parents',
      section: 'Section 80D (Parents)',
      title: 'Health Insurance — Parents',
      regimeScope: 'Old Regime Only',
      currentAmount: num(deductions.section80DParents),
      maxEligibleAmount: maxParents80D,
      unusedHeadroom: unusedParents80D,
      estimatedTaxSavingsOld: saveOld,
      estimatedTaxSavingsNew: 0,
      bestSavingsAmount: saveOld,
      recommendedAction: `Add parents' health insurance premium or senior medical expenditure up to ₹${unusedParents80D.toLocaleString('en-IN')}.`,
      eligibilityNote: `Cap is ₹25,000 (₹50,000 if parents are aged 60+). Valid only under Old Tax Regime.`,
      applyField: { target: 'deduction', field: 'section80DParents', suggestedValue: maxParents80D },
    });
  }

  // 6. Section 24(b) Home Loan Interest
  const unused24b = Math.max(0, limits.section24bSelfOccupied - num(income.selfOccupiedLoanInterest));
  if (unused24b > 0 && num(income.selfOccupiedLoanInterest) > 0) {
    const saveOld = testOldSaving({}, { selfOccupiedLoanInterest: limits.section24bSelfOccupied });
    opportunities.push({
      id: 'sec-24b',
      section: 'Section 24(b)',
      title: 'Home Loan Interest Deduction',
      regimeScope: 'Old Regime Only',
      currentAmount: num(income.selfOccupiedLoanInterest),
      maxEligibleAmount: limits.section24bSelfOccupied,
      unusedHeadroom: unused24b,
      estimatedTaxSavingsOld: saveOld,
      estimatedTaxSavingsNew: 0,
      bestSavingsAmount: saveOld,
      recommendedAction: `You have ₹${unused24b.toLocaleString('en-IN')} headroom remaining toward the ₹2,00,000 self-occupied home loan interest cap.`,
      eligibilityNote: 'Applies to self-occupied residential property where construction is completed within 5 years. Old Tax Regime only.',
    });
  }

  // 7. Section 80E Education Loan Interest (informational if unused)
  if (num(deductions.section80E) === 0 && oldRes.totalTax > 0) {
    opportunities.push({
      id: 'sec-80e',
      section: 'Section 80E',
      title: 'Higher Education Loan Interest',
      regimeScope: 'Old Regime Only',
      currentAmount: 0,
      maxEligibleAmount: 0,
      unusedHeadroom: 0,
      estimatedTaxSavingsOld: 0,
      estimatedTaxSavingsNew: 0,
      bestSavingsAmount: 0,
      recommendedAction: 'If you service an education loan for yourself, spouse, or children, claim the full annual interest paid under Section 80E.',
      eligibilityNote: 'No maximum rupee cap; available for 8 consecutive assessment years starting from repayment year under Old Tax Regime.',
    });
  }

  // 8. Section 80G Charitable Donations
  if (num(deductions.section80G) === 0 && oldRes.totalTax > 0) {
    opportunities.push({
      id: 'sec-80g',
      section: 'Section 80G',
      title: 'Eligible Charitable Donations',
      regimeScope: 'Old Regime Only',
      currentAmount: 0,
      maxEligibleAmount: 0,
      unusedHeadroom: 0,
      estimatedTaxSavingsOld: 0,
      estimatedTaxSavingsNew: 0,
      bestSavingsAmount: 0,
      recommendedAction: 'Donations to notified relief funds and approved charities qualify for 50% or 100% deduction (non-cash above ₹2,000).',
      eligibilityNote: 'Requires valid 80G receipt / Form 10BE certificate from the donee organization. Old Tax Regime only.',
    });
  }

  return opportunities.sort((a, b) => b.bestSavingsAmount - a.bestSavingsAmount);
}

export function compareTaxRegimes(
  fy: FinancialYearId,
  income: IncomeInput,
  deductions: DeductionsInput,
  profile: TaxpayerProfileInput
): FullTaxComparison {
  const rule = getTaxRule(fy);
  const oldRegime = computeSingleRegime(fy, 'old', income, deductions, profile);
  const newRegime = computeSingleRegime(fy, 'new', income, deductions, profile);

  const recommendedRegime: TaxRegime =
    newRegime.totalTax <= oldRegime.totalTax ? 'new' : 'old';
  const annualSavings = Math.abs(oldRegime.totalTax - newRegime.totalTax);
  const monthlySavings = Math.round(annualSavings / 12);

  const breakEvenDeductionsForOld = calculateBreakEvenDeductions(
    fy,
    income,
    deductions,
    profile,
    oldRegime.totalTax,
    newRegime.totalTax
  );

  let explanation = '';
  if (oldRegime.totalTax === 0 && newRegime.totalTax === 0) {
    explanation = `Under ${rule.label}, both regimes result in ₹0 estimated tax after standard deduction and Section 87A rebate. The New Tax Regime is simpler as it requires no investment proofs.`;
  } else if (annualSavings === 0) {
    explanation = `Both regimes produce the exact same tax liability of ₹${newRegime.totalTax.toLocaleString('en-IN')}. The New Tax Regime is generally easier to file because it needs fewer documents.`;
  } else if (recommendedRegime === 'new') {
    explanation = `The New Tax Regime saves you ₹${annualSavings.toLocaleString('en-IN')} per year (₹${monthlySavings.toLocaleString('en-IN')}/month) compared to the Old Regime. Its lower slab rates and higher standard deduction/rebate outweigh your current Old Regime exemptions and deductions.${breakEvenDeductionsForOld && breakEvenDeductionsForOld > 0 ? ` You would need about ₹${breakEvenDeductionsForOld.toLocaleString('en-IN')} in additional deductions/exemptions for the Old Regime to match it.` : ''}`;
  } else {
    explanation = `The Old Tax Regime saves you ₹${annualSavings.toLocaleString('en-IN')} per year (₹${monthlySavings.toLocaleString('en-IN')}/month) because your claimed exemptions (HRA, home loan interest) and Chapter VI-A deductions reduce taxable income enough to beat the New Regime's lower slab rates.`;
  }

  const opportunities = buildOpportunities(fy, income, deductions, profile, oldRegime, newRegime);

  return {
    financialYear: fy,
    assessmentYearLabel: rule.assessmentYearLabel,
    legislation: rule.legislation,
    profile,
    income,
    deductions,
    oldRegime,
    newRegime,
    recommendedRegime,
    annualSavings,
    monthlySavings,
    breakEvenDeductionsForOld,
    explanation,
    opportunities,
  };
}
