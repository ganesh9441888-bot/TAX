import React, { useState } from 'react';
import {
  FileDown,
  Loader2,
  RotateCcw,
  Save,
  Scale,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  calculateHraExemption,
  DEFAULT_DEDUCTIONS_INPUT,
  DEFAULT_INCOME_INPUT,
  type DeductionsInput,
  type IncomeInput,
} from '../lib/taxEngine.ts';
import { getTaxRule } from '../lib/taxRules.ts';
import { formatINR } from '../lib/formatters.ts';
import { downloadTaxReportPdf } from '../lib/pdfGenerator.ts';

function CurrencyField({
  id,
  label,
  value,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (val: number) => void;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 select-none">
          ₹
        </span>
        <input
          id={id}
          type="number"
          min={0}
          step={1000}
          value={value === 0 ? '' : value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            onChange(Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, 1_000_000_000) : 0);
          }}
          placeholder="0"
          className="w-full h-10 pl-7 pr-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm text-slate-900 dark:text-slate-100 tabular-nums focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none"
        />
      </div>
      {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

export function CalculatorPage() {
  const {
    user,
    profile,
    financialYear,
    income,
    deductions,
    setIncome,
    setDeductions,
    comparison,
    saveTaxData,
    setPage,
    notify,
    openAuthModal,
  } = useApp();

  const [saving, setSaving] = useState(false);
  const [snapshotting, setSnapshotting] = useState(false);
  const [previewRegime, setPreviewRegime] = useState<'new' | 'old'>(comparison.recommendedRegime);
  const [activeTab, setActiveTab] = useState<'salary' | 'other' | 'deductions'>('salary');

  const rule = getTaxRule(financialYear);
  const hraExempt = calculateHraExemption(income);
  const selectedResult = previewRegime === 'new' ? comparison.newRegime : comparison.oldRegime;

  const patchIncome = <K extends keyof IncomeInput>(key: K, val: IncomeInput[K]) => {
    setIncome((prev) => ({ ...prev, [key]: val }));
  };

  const patchDeduction = <K extends keyof DeductionsInput>(key: K, val: DeductionsInput[K]) => {
    setDeductions((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveTaxData();
      if (user) {
        notify(`Tax profile saved for FY ${financialYear}.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save tax details.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSnapshot = async () => {
    if (!user) {
      notify('Sign in to save named calculation snapshots.', 'info');
      openAuthModal('login');
      return;
    }
    setSnapshotting(true);
    try {
      await saveTaxData();
      await apiRequest('/api/calculations', {
        method: 'POST',
        body: JSON.stringify({
          financialYear,
          label: `Estimate — ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
          selectedRegime: previewRegime,
          income,
          deductions,
        }),
      });
      notify('Calculation snapshot added to history.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save snapshot.', 'error');
    } finally {
      setSnapshotting(false);
    }
  };

  const handleReset = () => {
    setIncome({ ...DEFAULT_INCOME_INPUT });
    setDeductions({ ...DEFAULT_DEDUCTIONS_INPUT });
    notify('All fields cleared to zero. Click Save to persist changes.', 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            FY {financialYear} · {rule.assessmentYearLabel}
          </p>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mt-1">
            Income Tax Calculator
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Details
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Form */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-5">
          {/* Form Section Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {[
              { id: 'salary' as const, label: 'Salary & HRA' },
              { id: 'other' as const, label: 'Business, Rental & Interest' },
              { id: 'deductions' as const, label: 'Deductions (80C–80G)' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'salary' && (
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Salary &amp; House Rent Allowance
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Enter annual figures in INR. Standard deduction ({formatINR(rule.newRegime.standardDeduction)} New / {formatINR(rule.oldRegime.standardDeduction)} Old) is applied automatically for salaried taxpayers.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CurrencyField
                  id="annualSalary"
                  label="Annual Salary (Gross / Fixed)"
                  value={income.annualSalary}
                  onChange={(v) => patchIncome('annualSalary', v)}
                  hint="Total salary excluding HRA & other allowances listed below"
                />
                <CurrencyField
                  id="basicSalary"
                  label="Basic Salary (for HRA & NPS)"
                  value={income.basicSalary}
                  onChange={(v) => patchIncome('basicSalary', v)}
                  hint="Used for Section 10(13A) HRA & 80CCD(2) caps"
                />
                <CurrencyField
                  id="da"
                  label="Dearness Allowance (DA)"
                  value={income.da}
                  onChange={(v) => patchIncome('da', v)}
                />
                <CurrencyField
                  id="otherAllowances"
                  label="Other Allowances (Bonus, Special, LTA)"
                  value={income.otherAllowances}
                  onChange={(v) => patchIncome('otherAllowances', v)}
                />
                <CurrencyField
                  id="hraReceived"
                  label="House Rent Allowance (HRA) Received"
                  value={income.hraReceived}
                  onChange={(v) => patchIncome('hraReceived', v)}
                />
                <CurrencyField
                  id="rentPaid"
                  label="Annual Rent Paid"
                  value={income.rentPaid}
                  onChange={(v) => patchIncome('rentPaid', v)}
                />
                <CurrencyField
                  id="exemptAllowances"
                  label="Exempt Allowances (LTA, etc. — Old Regime)"
                  value={income.exemptAllowances}
                  onChange={(v) => patchIncome('exemptAllowances', v)}
                />
                <CurrencyField
                  id="professionalTax"
                  label="Professional Tax Paid"
                  value={income.professionalTax}
                  onChange={(v) => patchIncome('professionalTax', v)}
                  hint="Max ₹2,500 deductible under Old Regime"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">City Type for HRA:</span>
                  <div className="flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => patchIncome('isMetro', true)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                        income.isMetro
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Metro (50%)
                    </button>
                    <button
                      type="button"
                      onClick={() => patchIncome('isMetro', false)}
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                        !income.isMetro
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Non-Metro (40%)
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  Computed HRA Exemption (Old Regime):{' '}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatINR(hraExempt)}
                  </strong>
                </p>
              </div>
            </div>
          )}

          {activeTab === 'other' && (
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Business, Rental &amp; Interest Income
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Let-out property automatically receives the statutory 30% standard deduction on Net Annual Value after municipal taxes.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CurrencyField
                  id="businessIncome"
                  label="Net Business / Freelance Income"
                  value={income.businessIncome}
                  onChange={(v) => patchIncome('businessIncome', v)}
                  hint="Net taxable profit from business or profession"
                />
                <CurrencyField
                  id="otherIncome"
                  label="Other Taxable Income"
                  value={income.otherIncome}
                  onChange={(v) => patchIncome('otherIncome', v)}
                  hint="Dividends, miscellaneous income taxed at slab rates"
                />
                <CurrencyField
                  id="rentalIncome"
                  label="Annual Rental Income (Let-Out Property)"
                  value={income.rentalIncome}
                  onChange={(v) => patchIncome('rentalIncome', v)}
                />
                <CurrencyField
                  id="municipalTaxesPaid"
                  label="Municipal Taxes Paid on Let-Out Property"
                  value={income.municipalTaxesPaid}
                  onChange={(v) => patchIncome('municipalTaxesPaid', v)}
                />
                <CurrencyField
                  id="letOutLoanInterest"
                  label="Home Loan Interest (Let-Out Property)"
                  value={income.letOutLoanInterest}
                  onChange={(v) => patchIncome('letOutLoanInterest', v)}
                />
                <CurrencyField
                  id="selfOccupiedLoanInterest"
                  label="Home Loan Interest (Self-Occupied, Sec 24(b))"
                  value={income.selfOccupiedLoanInterest}
                  onChange={(v) => patchIncome('selfOccupiedLoanInterest', v)}
                  hint="Capped at ₹2,00,000 under Old Regime only"
                />
                <CurrencyField
                  id="savingsInterest"
                  label="Savings Account Interest"
                  value={income.savingsInterest}
                  onChange={(v) => patchIncome('savingsInterest', v)}
                />
                <CurrencyField
                  id="fdOtherInterest"
                  label="FD / Recurring Deposit / Bond Interest"
                  value={income.fdOtherInterest}
                  onChange={(v) => patchIncome('fdOtherInterest', v)}
                />
              </div>
            </div>
          )}

          {activeTab === 'deductions' && (
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
              <div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  Eligible Deductions (Chapter VI-A &amp; NPS)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Only Employer NPS u/s 80CCD(2) and Standard Deduction apply under the New Tax Regime; all other sections apply strictly under the Old Tax Regime.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <CurrencyField
                  id="sec80c"
                  label="Section 80C (EPF, PPF, ELSS, LIC, Tuition)"
                  value={deductions.section80C}
                  onChange={(v) => patchDeduction('section80C', v)}
                  hint="Max ₹1,50,000 · Old Regime only"
                />
                <CurrencyField
                  id="sec80ccd1b"
                  label="Section 80CCD(1B) (Additional Self NPS)"
                  value={deductions.section80CCD1B}
                  onChange={(v) => patchDeduction('section80CCD1B', v)}
                  hint="Max ₹50,000 · Old Regime only"
                />
                <CurrencyField
                  id="sec80ccd2"
                  label="Section 80CCD(2) (Employer NPS)"
                  value={deductions.section80CCD2}
                  onChange={(v) => patchDeduction('section80CCD2', v)}
                  hint="Both regimes · Up to 14% Basic+DA (New) / 10% Pvt (Old)"
                />
                <CurrencyField
                  id="sec80dSelf"
                  label="Section 80D (Health Insurance — Self & Family)"
                  value={deductions.section80DSelf}
                  onChange={(v) => patchDeduction('section80DSelf', v)}
                  hint="Max ₹25,000 (₹50,000 if senior) · Old Regime only"
                />
                <CurrencyField
                  id="sec80dParents"
                  label="Section 80D (Health Insurance — Parents)"
                  value={deductions.section80DParents}
                  onChange={(v) => patchDeduction('section80DParents', v)}
                  hint={
                    deductions.parentsAreSenior
                      ? 'Max ₹50,000 (senior parents) · Old Regime only'
                      : 'Max ₹25,000 (below 60) · Old Regime only'
                  }
                />
                <CurrencyField
                  id="sec80e"
                  label="Section 80E (Education Loan Interest)"
                  value={deductions.section80E}
                  onChange={(v) => patchDeduction('section80E', v)}
                  hint="No upper limit · Old Regime only"
                />
                <CurrencyField
                  id="sec80g"
                  label="Section 80G (Eligible Donations)"
                  value={deductions.section80G}
                  onChange={(v) => patchDeduction('section80G', v)}
                  hint="Enter qualifying deductible amount · Old Regime only"
                />
                <CurrencyField
                  id="sec80ttattb"
                  label="Section 80TTA / 80TTB (Deposit Interest)"
                  value={deductions.section80TTATTB}
                  onChange={(v) => patchDeduction('section80TTATTB', v)}
                  hint="Max ₹10,000 (80TTA) or ₹50,000 (80TTB senior)"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer w-fit">
                <input
                  type="checkbox"
                  checked={deductions.parentsAreSenior}
                  onChange={(e) => patchDeduction('parentsAreSenior', e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Parents are Senior Citizens (aged 60 years or above)
              </label>
            </div>
          )}
        </div>

        {/* Right: Sticky Live Result Summary */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24 space-y-4">
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Live Tax Breakdown
              </h3>
              <div className="flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewRegime('new')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    previewRegime === 'new'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  New
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewRegime('old')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    previewRegime === 'old'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Old
                </button>
              </div>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Gross Income</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatINR(selectedResult.grossIncomeBeforeExemptions)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Exemptions &amp; Std. Ded.</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                  -{formatINR(
                    selectedResult.hraExemption +
                      selectedResult.otherExemptAllowances +
                      selectedResult.standardDeduction +
                      selectedResult.professionalTaxDeduction
                  )}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-medium">
                <span className="text-slate-800 dark:text-slate-200">Gross Total Income</span>
                <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                  {formatINR(selectedResult.grossTotalIncome)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Chapter VI-A Deductions</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                  -{formatINR(selectedResult.totalChapterVIADeductions)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-medium">
                <span className="text-slate-800 dark:text-slate-200">Taxable Income (u/s 288A)</span>
                <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                  {formatINR(selectedResult.taxableIncome)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Base Slab Tax</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatINR(selectedResult.baseTax)}
                </span>
              </div>
              {(selectedResult.rebate87A > 0 || selectedResult.marginalRelief87A > 0) && (
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Rebate 87A &amp; Relief</span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    -{formatINR(selectedResult.rebate87A + selectedResult.marginalRelief87A)}
                  </span>
                </div>
              )}
              {selectedResult.surcharge > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">
                    Surcharge ({selectedResult.surchargeRatePercent}%)
                  </span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatINR(selectedResult.surcharge)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Health &amp; Edu. Cess (4%)</span>
                <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatINR(selectedResult.healthEducationCess)}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-baseline justify-between">
                <span className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                  Estimated Tax Liability
                </span>
                <span className="font-mono font-bold text-2xl text-blue-700 dark:text-blue-400 tabular-nums">
                  {formatINR(selectedResult.totalTax)}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                Effective rate {selectedResult.effectiveTaxRatePercent}% · Monthly TDS ≈{' '}
                {formatINR(selectedResult.monthlyTaxEstimate)}
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-900 dark:text-emerald-200">
              <strong className="font-semibold">
                {comparison.recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'} is lower
              </strong>{' '}
              by <span className="font-mono font-semibold tabular-nums">{formatINR(comparison.annualSavings)}</span>/yr.
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleSaveSnapshot}
                disabled={snapshotting}
                className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5"
              >
                {snapshotting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Snapshot
              </button>
              <button
                type="button"
                onClick={() => {
                  downloadTaxReportPdf(
                    comparison,
                    profile?.fullName || 'Taxpayer',
                    `Tax Calculation — FY ${financialYear}`,
                    profile?.panMasked
                  );
                  notify('PDF report downloaded.', 'success');
                }}
                className="h-9 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <FileDown className="w-3.5 h-3.5" />
                Export PDF
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPage('comparison')}
              className="w-full h-9 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Scale className="w-3.5 h-3.5" />
              View Full Regime Comparison
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
