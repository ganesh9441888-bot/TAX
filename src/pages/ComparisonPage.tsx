import React, { useMemo, useState } from 'react';
import { Check, FileDown, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import { computeSingleRegime } from '../lib/taxEngine.ts';
import { formatCompactINR, formatINR } from '../lib/formatters.ts';
import { downloadTaxReportPdf } from '../lib/pdfGenerator.ts';

export function ComparisonPage() {
  const {
    user,
    profile,
    financialYear,
    income,
    deductions,
    comparison,
    theme,
    updateProfile,
    setPage,
    notify,
    openAuthModal,
  } = useApp();

  const [extraOldDeductions, setExtraOldDeductions] = useState(0);
  const [updatingPref, setUpdatingPref] = useState(false);

  const simulatedOld = useMemo(() => {
    if (extraOldDeductions === 0) return comparison.oldRegime;
    return computeSingleRegime(
      financialYear,
      'old',
      income,
      { ...deductions, otherDeductions: deductions.otherDeductions + extraOldDeductions },
      comparison.profile
    );
  }, [extraOldDeductions, comparison, financialYear, income, deductions]);

  const rows = [
    {
      label: 'Gross Annual Income (before exemptions)',
      old: comparison.oldRegime.grossIncomeBeforeExemptions,
      new: comparison.newRegime.grossIncomeBeforeExemptions,
    },
    {
      label: 'HRA Exemption (Section 10(13A))',
      old: comparison.oldRegime.hraExemption,
      new: comparison.newRegime.hraExemption,
    },
    {
      label: 'Other Exempt Allowances & Professional Tax',
      old: comparison.oldRegime.otherExemptAllowances + comparison.oldRegime.professionalTaxDeduction,
      new: comparison.newRegime.otherExemptAllowances + comparison.newRegime.professionalTaxDeduction,
    },
    {
      label: 'Standard Deduction',
      old: comparison.oldRegime.standardDeduction,
      new: comparison.newRegime.standardDeduction,
    },
    {
      label: 'Net House Property Income / (Loss)',
      old: comparison.oldRegime.netHousePropertyIncome,
      new: comparison.newRegime.netHousePropertyIncome,
    },
    {
      label: 'Gross Total Income',
      old: comparison.oldRegime.grossTotalIncome,
      new: comparison.newRegime.grossTotalIncome,
      bold: true,
    },
    {
      label: 'Chapter VI-A & Employer NPS Deductions',
      old: comparison.oldRegime.totalChapterVIADeductions,
      new: comparison.newRegime.totalChapterVIADeductions,
    },
    {
      label: 'Net Taxable Income (rounded u/s 288A)',
      old: comparison.oldRegime.taxableIncome,
      new: comparison.newRegime.taxableIncome,
      bold: true,
    },
    {
      label: 'Base Income Tax on Slabs',
      old: comparison.oldRegime.baseTax,
      new: comparison.newRegime.baseTax,
    },
    {
      label: 'Less: Section 87A Rebate & Marginal Relief',
      old: comparison.oldRegime.rebate87A + comparison.oldRegime.marginalRelief87A,
      new: comparison.newRegime.rebate87A + comparison.newRegime.marginalRelief87A,
    },
    {
      label: 'Surcharge (after marginal relief)',
      old: comparison.oldRegime.surcharge,
      new: comparison.newRegime.surcharge,
    },
    {
      label: 'Health & Education Cess (4%)',
      old: comparison.oldRegime.healthEducationCess,
      new: comparison.newRegime.healthEducationCess,
    },
    {
      label: 'Final Estimated Tax Liability (u/s 288B)',
      old: comparison.oldRegime.totalTax,
      new: comparison.newRegime.totalTax,
      highlight: true,
    },
  ];

  const chartData = [
    { name: 'Base Tax', Old: Math.round(comparison.oldRegime.baseTax), New: Math.round(comparison.newRegime.baseTax) },
    {
      name: 'After Rebate',
      Old: Math.round(comparison.oldRegime.taxAfterRebate),
      New: Math.round(comparison.newRegime.taxAfterRebate),
    },
    {
      name: 'Cess & Surcharge',
      Old: Math.round(comparison.oldRegime.surcharge + comparison.oldRegime.healthEducationCess),
      New: Math.round(comparison.newRegime.surcharge + comparison.newRegime.healthEducationCess),
    },
    {
      name: 'Final Tax',
      Old: Math.round(comparison.oldRegime.totalTax),
      New: Math.round(comparison.newRegime.totalTax),
    },
  ];

  const axisColor = theme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tooltipBg = theme === 'dark' ? '#0f172a' : '#ffffff';
  const tooltipBorder = theme === 'dark' ? '#334155' : '#e2e8f0';

  const handleSelectRegime = async (regime: 'new' | 'old') => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    setUpdatingPref(true);
    try {
      await updateProfile({ preferredRegime: regime });
      notify(`Preferred regime updated to ${regime === 'new' ? 'New' : 'Old'} Tax Regime.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update preferred regime.', 'error');
    } finally {
      setUpdatingPref(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            FY {financialYear} · {comparison.assessmentYearLabel}
          </p>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mt-1">
            Old vs New Tax Regime Comparison
          </h2>
        </div>
        <button
          onClick={() => {
            downloadTaxReportPdf(
              comparison,
              profile?.fullName || 'Taxpayer',
              `Regime Comparison — FY ${financialYear}`,
              profile?.panMasked
            );
            notify('Comparison PDF downloaded.', 'success');
          }}
          className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
        >
          <FileDown className="w-3.5 h-3.5" />
          Download Comparison PDF
        </button>
      </div>

      {/* Verdict Summary Banner */}
      <div className="p-6 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            Recommended Regime · FY {financialYear}
          </p>
          <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {comparison.recommendedRegime === 'new' ? 'New Tax Regime' : 'Old Tax Regime'} saves{' '}
            <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatINR(comparison.annualSavings)}
            </span>{' '}
            per year
          </h3>
          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {comparison.explanation}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            disabled={updatingPref}
            onClick={() => handleSelectRegime(comparison.recommendedRegime)}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            {profile?.preferredRegime === comparison.recommendedRegime
              ? 'Selected as Preferred'
              : `Choose ${comparison.recommendedRegime === 'new' ? 'New' : 'Old'} Regime`}
          </button>
        </div>
      </div>

      {/* Side-by-Side Winner Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {(['old', 'new'] as const).map((reg) => {
          const data = reg === 'old' ? comparison.oldRegime : comparison.newRegime;
          const isRec = comparison.recommendedRegime === reg;
          const isPref = profile?.preferredRegime === reg;
          return (
            <div
              key={reg}
              className={`p-6 rounded-xl bg-white dark:bg-slate-900 border ${
                isRec
                  ? 'border-emerald-500 dark:border-emerald-600'
                  : 'border-slate-200 dark:border-slate-800'
              } space-y-4`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {reg === 'old' ? 'Old Tax Regime' : 'New Tax Regime (Default)'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isRec ? 'Lower estimated tax' : 'Higher estimated tax'}
                    {isPref ? ' · Currently selected' : ''}
                  </p>
                </div>
                <button
                  disabled={updatingPref}
                  onClick={() => handleSelectRegime(reg)}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {isPref ? 'Preferred' : 'Set preferred'}
                </button>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="font-mono font-bold text-3xl text-slate-900 dark:text-white tabular-nums">
                  {formatINR(data.totalTax)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {data.effectiveTaxRatePercent}% effective
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Taxable Income</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(data.taxableIncome)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Monthly TDS Est.</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(data.monthlyTaxEstimate)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Total Deductions</span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatINR(data.totalChapterVIADeductions + data.standardDeduction + data.hraExemption)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Marginal Slab Rate</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {data.marginalTaxRatePercent}%
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Break-Even Simulator & Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white mb-4">
            Tax Component Comparison
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{ backgroundColor: tooltipBg, borderColor: tooltipBorder, borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Old" name="Old Regime" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="New" name="New Regime" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Break-Even Deduction Simulator
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Slide to test how additional Old Regime exemptions or deductions change the outcome.
            </p>

            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Extra Old Regime Deductions
                </span>
                <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                  {formatINR(extraOldDeductions)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={800000}
                step={10000}
                value={extraOldDeductions}
                onChange={(e) => setExtraOldDeductions(Number(e.target.value))}
                className="w-full accent-blue-700 cursor-pointer"
                aria-label="Extra Old Regime deductions"
              />
              <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                <span>₹0</span>
                <span>₹4L</span>
                <span>₹8L</span>
              </div>
            </div>

            <div className="mt-5 space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Simulated Old Tax</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatINR(simulatedOld.totalTax)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">New Regime Tax</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatINR(comparison.newRegime.totalTax)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="font-medium text-slate-800 dark:text-slate-200">Result</span>
                <span
                  className={`font-semibold text-xs ${
                    simulatedOld.totalTax < comparison.newRegime.totalTax
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-blue-700 dark:text-blue-400'
                  }`}
                >
                  {simulatedOld.totalTax < comparison.newRegime.totalTax
                    ? `Old wins by ${formatINR(comparison.newRegime.totalTax - simulatedOld.totalTax)}`
                    : simulatedOld.totalTax === comparison.newRegime.totalTax
                    ? 'Exact tie'
                    : `New wins by ${formatINR(simulatedOld.totalTax - comparison.newRegime.totalTax)}`}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => setPage('optimization')}
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Explore Eligible Deductions
          </button>
        </div>
      </div>

      {/* Full Side-by-Side Line Item Table */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Detailed Side-by-Side Calculation Sheet
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="text-left px-6 py-3 font-medium">Component</th>
                <th className="text-right px-4 py-3 font-medium">Old Tax Regime</th>
                <th className="text-right px-4 py-3 font-medium">New Tax Regime</th>
                <th className="text-right px-6 py-3 font-medium">Difference (Old − New)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((row) => {
                const diff = row.old - row.new;
                return (
                  <tr
                    key={row.label}
                    className={
                      row.highlight
                        ? 'bg-blue-50/70 dark:bg-blue-950/35 font-semibold'
                        : row.bold
                        ? 'bg-slate-50/60 dark:bg-slate-800/30 font-medium'
                        : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
                    }
                  >
                    <td className="px-6 py-3 text-slate-800 dark:text-slate-200">{row.label}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatINR(row.old)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatINR(row.new)}
                    </td>
                    <td
                      className={`px-6 py-3 text-right font-mono tabular-nums ${
                        diff === 0
                          ? 'text-slate-400'
                          : row.highlight
                          ? diff > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-blue-700 dark:text-blue-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {diff === 0 ? '—' : `${diff > 0 ? '+' : ''}${formatINR(diff)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
