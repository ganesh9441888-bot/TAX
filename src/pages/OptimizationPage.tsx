import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatINR } from '../lib/formatters.ts';
import type { DeductionsInput, IncomeInput, OptimizationOpportunity } from '../lib/taxEngine.ts';

export function OptimizationPage() {
  const {
    user,
    financialYear,
    income,
    deductions,
    setIncome,
    setDeductions,
    comparison,
    saveTaxData,
    setPage,
    notify,
  } = useApp();

  const [filter, setFilter] = useState<'all' | 'new' | 'old'>('all');
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const filtered = comparison.opportunities.filter((opp) => {
    if (filter === 'new') return opp.regimeScope !== 'Old Regime Only';
    if (filter === 'old') return opp.regimeScope === 'Old Regime Only';
    return true;
  });

  const totalPotentialNew = comparison.opportunities.reduce(
    (sum, o) => sum + o.estimatedTaxSavingsNew,
    0
  );
  const totalPotentialOld = comparison.opportunities.reduce(
    (sum, o) => sum + o.estimatedTaxSavingsOld,
    0
  );

  const handleApplyOpportunity = async (opp: OptimizationOpportunity) => {
    if (!opp.applyField) return;
    setApplyingId(opp.id);
    try {
      const nextIncome: IncomeInput =
        opp.applyField.target === 'income'
          ? { ...income, [opp.applyField.field]: opp.applyField.suggestedValue }
          : income;
      const nextDeductions: DeductionsInput =
        opp.applyField.target === 'deduction'
          ? { ...deductions, [opp.applyField.field]: opp.applyField.suggestedValue }
          : deductions;

      setIncome(nextIncome);
      setDeductions(nextDeductions);

      if (user) {
        await saveTaxData(nextIncome, nextDeductions);
        notify(`${opp.section} updated to ${formatINR(opp.applyField.suggestedValue)} and saved.`, 'success');
      } else {
        notify(`${opp.section} updated in preview to ${formatINR(opp.applyField.suggestedValue)}.`, 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to apply optimization.', 'error');
    } finally {
      setApplyingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            FY {financialYear} · Based on your entered income &amp; deductions
          </p>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mt-1">
            Tax Optimization &amp; Recommendations
          </h2>
        </div>
        <button
          onClick={() => setPage('calculator')}
          className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
        >
          Update Tax Inputs
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Potential Savings Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            New Regime Opportunity (80CCD(2))
          </p>
          <p className="font-mono font-semibold text-2xl text-emerald-700 dark:text-emerald-400 mt-2 tabular-nums">
            {formatINR(totalPotentialNew)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Valid without opting out of New Regime
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Old Regime Combined Potential
          </p>
          <p className="font-mono font-semibold text-2xl text-blue-700 dark:text-blue-400 mt-2 tabular-nums">
            {formatINR(totalPotentialOld)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across 80C, 80CCD, 80D &amp; 24(b) headroom
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Current Recommended Regime
          </p>
          <p className="font-display font-bold text-2xl text-slate-900 dark:text-white mt-2">
            {comparison.recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Current tax {formatINR(comparison.recommendedRegime === 'new' ? comparison.newRegime.totalTax : comparison.oldRegime.totalTax)}
          </p>
        </div>
      </div>

      {/* Filter Segmented Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {[
            { id: 'all' as const, label: 'All Provisions' },
            { id: 'new' as const, label: 'Available in New Regime' },
            { id: 'old' as const, label: 'Old Regime Only' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {filtered.length} suggestion{filtered.length === 1 ? '' : 's'} shown
        </p>
      </div>

      {/* Opportunity Cards */}
      {filtered.length === 0 ? (
        <div className="p-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-3" />
          <p className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Deductions in this view are fully utilized
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Switch filter tabs or update your income details to review other provisions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((opp) => {
            const utilization =
              opp.maxEligibleAmount > 0
                ? Math.min(100, Math.round((opp.currentAmount / opp.maxEligibleAmount) * 100))
                : 0;
            return (
              <div
                key={opp.id}
                className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                        {opp.section} · {opp.regimeScope}
                      </p>
                      <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white mt-0.5">
                        {opp.title}
                      </h3>
                    </div>
                    {opp.bestSavingsAmount > 0 && (
                      <div className="text-right shrink-0">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Est. saving</p>
                        <p className="font-mono font-semibold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatINR(opp.bestSavingsAmount)}
                        </p>
                      </div>
                    )}
                  </div>

                  {opp.maxEligibleAmount > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="text-slate-600 dark:text-slate-400">
                          Claimed {formatINR(opp.currentAmount)} of {formatINR(opp.maxEligibleAmount)}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">{utilization}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-700 dark:bg-blue-500 transition-transform origin-left"
                          style={{ width: `${utilization}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {opp.recommendedAction}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Eligibility: {opp.eligibilityNote}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>Old saving: {formatINR(opp.estimatedTaxSavingsOld)}</span>
                    <span>New saving: {formatINR(opp.estimatedTaxSavingsNew)}</span>
                  </div>
                  {opp.applyField && (
                    <button
                      disabled={applyingId === opp.id}
                      onClick={() => handleApplyOpportunity(opp)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      {applyingId === opp.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      Apply Max
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Deduction Applicability Matrix */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Regime Eligibility Reference
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="text-left px-6 py-3 font-medium">Section</th>
                <th className="text-left px-4 py-3 font-medium">Provision</th>
                <th className="text-right px-4 py-3 font-medium">Old Eligible</th>
                <th className="text-right px-4 py-3 font-medium">New Eligible</th>
                <th className="text-left px-6 py-3 font-medium">Rule Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {comparison.oldRegime.deductionItems.map((item) => {
                const newItem = comparison.newRegime.deductionItems.find((n) => n.code === item.code);
                return (
                  <tr key={item.code} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="px-6 py-3 font-mono font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {item.code}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{item.title}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-900 dark:text-white tabular-nums">
                      {item.allowedInOld ? formatINR(item.eligible) : 'Not allowed'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {item.allowedInNew ? (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          {formatINR(newItem?.eligible ?? 0)}
                        </span>
                      ) : (
                        <span className="text-slate-400">Not allowed</span>
                      )}
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-500 dark:text-slate-400">{item.note}</td>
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
