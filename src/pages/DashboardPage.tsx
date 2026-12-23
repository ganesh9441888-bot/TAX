import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  FileDown,
  Scale,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatCompactINR, formatDateShort, formatINR } from '../lib/formatters.ts';
import { downloadTaxReportPdf } from '../lib/pdfGenerator.ts';

interface SavedCalculation {
  id: string;
  financialYear: string;
  label: string;
  selectedRegime: string;
  recommendedRegime: string;
  grossTotalIncome: number;
  oldTaxLiability: number;
  newTaxLiability: number;
  estimatedSavings: number;
  createdAt: string;
}

export function DashboardPage() {
  const {
    user,
    profile,
    financialYear,
    comparison,
    theme,
    setPage,
    openAuthModal,
    notify,
  } = useApp();
  const [history, setHistory] = useState<SavedCalculation[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    if (!user) {
      setHistory([]);
      return;
    }
    let active = true;
    setHistoryLoading(true);
    apiRequest<{ calculations: SavedCalculation[] }>('/api/calculations')
      .then((res) => {
        if (active) setHistory(res.calculations);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, financialYear]);

  const activeRegime = comparison.recommendedRegime;
  const activeResult = activeRegime === 'new' ? comparison.newRegime : comparison.oldRegime;

  const regimeChartData = [
    {
      name: 'Gross Total Income',
      Old: comparison.oldRegime.grossTotalIncome,
      New: comparison.newRegime.grossTotalIncome,
    },
    {
      name: 'Taxable Income',
      Old: comparison.oldRegime.taxableIncome,
      New: comparison.newRegime.taxableIncome,
    },
    {
      name: 'Total Tax Liability',
      Old: comparison.oldRegime.totalTax,
      New: comparison.newRegime.totalTax,
    },
  ];

  const incomeComposition = [
    { name: 'Salary', value: comparison.newRegime.grossSalary, color: '#1d4ed8' },
    { name: 'Business', value: comparison.income.businessIncome, color: '#059669' },
    { name: 'Rental', value: comparison.income.rentalIncome, color: '#0284c7' },
    {
      name: 'Interest & Other',
      value: comparison.newRegime.interestAndOtherIncome,
      color: '#10b981',
    },
  ].filter((d) => d.value > 0);

  const slabData = activeResult.slabBreakup.map((s) => ({
    slab: s.label,
    tax: Math.round(s.taxAmount),
    rate: `${s.ratePercent}%`,
  }));

  const topOpportunities = comparison.opportunities
    .filter((o) => o.bestSavingsAmount > 0)
    .slice(0, 4);

  const axisColor = theme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tooltipBg = theme === 'dark' ? '#0f172a' : '#ffffff';
  const tooltipBorder = theme === 'dark' ? '#334155' : '#e2e8f0';

  const handleQuickPdf = () => {
    downloadTaxReportPdf(
      comparison,
      profile?.fullName || 'Taxpayer',
      `Tax Summary — FY ${financialYear}`,
      profile?.panMasked
    );
    notify('PDF tax summary downloaded.', 'success');
  };

  return (
    <div className="space-y-8">
      {/* Guest Sign-in Notice */}
      {!user && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-blue-950 dark:text-blue-200">
              Viewing live guest preview
            </p>
            <p className="text-xs text-blue-800/80 dark:text-blue-300/80 mt-0.5">
              Sign in or try the sample account to persist your income, saved snapshots, reports, and AI chat history in SQLite.
            </p>
          </div>
          <button
            onClick={() => openAuthModal('login')}
            className="h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Sign In / Register
          </button>
        </div>
      )}

      {/* Heading + Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            FY {financialYear} · {comparison.assessmentYearLabel}
          </p>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mt-1">
            {profile ? `${profile.fullName}'s Tax Overview` : 'Tax Planning Overview'}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setPage('calculator')}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap"
          >
            <Calculator className="w-3.5 h-3.5" />
            Edit Income
          </button>
          <button
            onClick={handleQuickPdf}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Annual Gross Income</p>
          <p className="font-mono font-semibold text-2xl text-slate-900 dark:text-white mt-2 tabular-nums">
            {formatINR(comparison.newRegime.grossIncomeBeforeExemptions)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            Est. take-home {formatCompactINR(activeResult.annualTakeHomeEstimate)}/yr
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Estimated Tax Liability</p>
          <p className="font-mono font-semibold text-2xl text-slate-900 dark:text-white mt-2 tabular-nums">
            {formatINR(activeResult.totalTax)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            Effective rate {activeResult.effectiveTaxRatePercent}% · {formatINR(activeResult.monthlyTaxEstimate)}/mo
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Estimated Tax Savings</p>
          <p className="font-mono font-semibold text-2xl text-emerald-700 dark:text-emerald-400 mt-2 tabular-nums">
            {formatINR(comparison.annualSavings)}
          </p>
          <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
            {formatINR(comparison.monthlySavings)}/mo vs {activeRegime === 'new' ? 'Old' : 'New'} regime
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Recommended Regime</p>
          <p className="font-display font-bold text-2xl text-blue-700 dark:text-blue-400 mt-2">
            {activeRegime === 'new' ? 'New Regime' : 'Old Regime'}
          </p>
          <button
            onClick={() => setPage('comparison')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline mt-1.5 inline-flex items-center gap-1"
          >
            Compare side by side
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Old vs New Tax Regime Breakdown
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Comparison of income base, taxable income, and final tax
              </p>
            </div>
            <Scale className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={regimeChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Old" name="Old Regime" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="New" name="New Regime" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Income Composition
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Distribution of gross annual income across heads
            </p>
          </div>
          {incomeComposition.length > 0 ? (
            <div className="flex-1 flex flex-col justify-between">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={incomeComposition}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {incomeComposition.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => formatINR(Number(value))}
                      contentStyle={{
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                {incomeComposition.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums">
                      {formatCompactINR(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm text-slate-500 dark:text-slate-400">No income entered yet.</p>
              <button
                onClick={() => setPage('calculator')}
                className="mt-3 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
              >
                Enter income details
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Slab Chart + Tax Planning Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="mb-4">
            <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
              Slab-Wise Tax ({activeRegime === 'new' ? 'New' : 'Old'} Regime)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Base tax generated before Section 87A rebate and 4% cess
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slabData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="slab" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatCompactINR(Number(v))}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value) => formatINR(Number(value))}
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="tax" name="Tax in Slab" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                Tax Planning Summary
              </h3>
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5">
              {comparison.explanation}
            </p>

            {topOpportunities.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {topOpportunities.map((opp) => (
                  <div key={opp.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {opp.section} · {opp.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {opp.regimeScope} · Headroom {formatINR(opp.unusedHeadroom)}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                      Save {formatINR(opp.bestSavingsAmount)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                All major deduction caps are currently utilized for your profile.
              </p>
            )}
          </div>

          <button
            onClick={() => setPage('optimization')}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline w-fit"
          >
            Open Tax Optimization Plan
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Saved Calculation Snapshots */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Saved Calculation History
          </h3>
          <button
            onClick={() => setPage('reports')}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
          >
            View all reports
          </button>
        </div>
        {!user ? (
          <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
            Sign in to view your saved tax calculation snapshots stored in the database.
          </div>
        ) : historyLoading ? (
          <div className="p-6 text-sm text-slate-500 dark:text-slate-400">Loading saved calculations…</div>
        ) : history.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
            No saved calculations yet. Use the Income Tax Calculator to save your first snapshot.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="text-left px-6 py-3 font-medium">Label</th>
                  <th className="text-left px-4 py-3 font-medium">FY</th>
                  <th className="text-right px-4 py-3 font-medium">Gross Income</th>
                  <th className="text-right px-4 py-3 font-medium">Old Tax</th>
                  <th className="text-right px-4 py-3 font-medium">New Tax</th>
                  <th className="text-right px-4 py-3 font-medium">Est. Savings</th>
                  <th className="text-right px-6 py-3 font-medium">Saved On</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.slice(0, 6).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-6 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      FY {row.financialYear}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatINR(row.grossTotalIncome)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatINR(row.oldTaxLiability)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatINR(row.newTaxLiability)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatINR(row.estimatedSavings)}
                    </td>
                    <td className="px-6 py-3 text-right text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateShort(row.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
