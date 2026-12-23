import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  Calculator,
  FileDown,
  Loader2,
  Scale,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { getTaxRule } from '../lib/taxRules.ts';
import { formatINR } from '../lib/formatters.ts';

const HERO_IMAGE = '/src/assets/images/hero_tax_workspace_1798003334315.jpg';

export function HomePage() {
  const {
    user,
    setPage,
    openAuthModal,
    loginDemo,
    financialYear,
    comparison,
  } = useApp();
  const [heroError, setHeroError] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const rule = getTaxRule(financialYear);

  const handleTryDemo = async () => {
    setDemoLoading(true);
    try {
      await loginDemo();
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="space-y-12">
      {/* Editorial 2-Column Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6 py-2">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            {rule.label} · {rule.assessmentYearLabel} · {rule.legislation}
          </p>

          <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-[42px] leading-[1.12] tracking-tight text-slate-900 dark:text-white max-w-2xl">
            Plan Indian income tax clearly before you file
          </h2>

          <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            Calculate your liability accurately across salary, HRA, rental, business, and interest income. Compare the Old and New tax regimes side by side, discover unused deductions, export PDF reports, and ask questions to your AI Tax Assistant.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {user ? (
              <button
                onClick={() => setPage('dashboard')}
                className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <>
                <button
                  onClick={() => openAuthModal('register')}
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Create Free Account
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={handleTryDemo}
                  disabled={demoLoading}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  {demoLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Try Sample Account
                </button>
              </>
            )}

            <button
              onClick={() => setPage('calculator')}
              className="inline-flex items-center gap-1.5 h-11 px-4 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Launch Calculator
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-100 to-blue-50 dark:from-slate-800 dark:to-slate-900">
            {!heroError ? (
              <img
                src={HERO_IMAGE}
                alt="Modern minimalist tax advisory workspace overlooking Mumbai skyline in morning light"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                <Scale className="w-10 h-10 text-blue-700 dark:text-blue-400 mb-3" />
                <p className="font-display font-semibold text-slate-800 dark:text-slate-100">
                  SmartTax Planning Workspace
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {rule.label} official Indian tax engine
                </p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent p-5">
              <p className="text-xs text-slate-200 font-medium">
                {user ? 'Your live estimate' : 'Sample preview'} · {rule.label}
              </p>
              <div className="flex items-baseline justify-between gap-4 mt-1">
                <p className="font-mono font-semibold text-xl text-white tabular-nums">
                  {formatINR(comparison.recommendedRegime === 'new' ? comparison.newRegime.totalTax : comparison.oldRegime.totalTax)}
                </p>
                <p className="text-xs font-medium text-emerald-300 tabular-nums whitespace-nowrap">
                  Saves {formatINR(comparison.annualSavings)} / yr
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Row */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {[
          {
            title: 'Income Tax Calculator',
            desc: 'Salary, HRA u/s 10(13A), rental income with 30% NAV deduction, business, and bank interest.',
            icon: Calculator,
            target: 'calculator' as const,
            cta: 'Open calculator',
          },
          {
            title: 'Old vs New Comparison',
            desc: 'Side-by-side slab breakup, Section 87A rebate, marginal relief, surcharge, and break-even analysis.',
            icon: Scale,
            target: 'comparison' as const,
            cta: 'Compare regimes',
          },
          {
            title: 'Deduction Optimizer',
            desc: 'Spot unused headroom in 80C, 80CCD(1B), 80CCD(2), 80D, 80E, 80G, and 24(b) with exact rupee savings.',
            icon: Sparkles,
            target: 'optimization' as const,
            cta: 'View opportunities',
          },
          {
            title: 'AI Assistant & PDF Reports',
            desc: 'Ask personalized tax questions grounded in your numbers and download crisp multi-page PDF summaries.',
            icon: Bot,
            target: 'assistant' as const,
            cta: 'Ask assistant',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex flex-col justify-between p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
            >
              <div>
                <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center mb-4">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {item.desc}
                </p>
              </div>
              <button
                onClick={() => setPage(item.target)}
                className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline w-fit"
              >
                {item.cta}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </section>

      {/* Verified Official Tax Slab Snapshot */}
      <section className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display font-semibold text-lg text-slate-900 dark:text-white">
              Official Slab Rates — {rule.label}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {rule.effectiveNote}
            </p>
          </div>
          <button
            onClick={() => setPage('reports')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            Export PDF Report
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-6">
            <div className="flex items-baseline justify-between mb-4">
              <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                New Tax Regime (Default)
              </h4>
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                Std. Ded. {formatINR(rule.newRegime.standardDeduction)} · Rebate up to {formatINR(rule.newRegime.rebate87ALimit)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="text-left pb-2 font-medium">Taxable Income Slab</th>
                    <th className="text-right pb-2 font-medium">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {rule.newRegime.slabs.map((slab, idx) => {
                    const prev = idx === 0 ? 0 : rule.newRegime.slabs[idx - 1].upto ?? 0;
                    const range =
                      slab.upto === null
                        ? `Above ${formatINR(prev)}`
                        : idx === 0
                        ? `Up to ${formatINR(slab.upto)}`
                        : `${formatINR(prev + 1)} – ${formatINR(slab.upto)}`;
                    return (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 text-slate-700 dark:text-slate-300 tabular-nums">{range}</td>
                        <td className="py-2.5 text-right font-mono font-medium text-slate-900 dark:text-white tabular-nums">
                          {slab.rate === 0 ? 'Nil' : `${Math.round(slab.rate * 100)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-6">
            <div className="flex items-baseline justify-between mb-4">
              <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                Old Tax Regime (Below 60 Years)
              </h4>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums">
                Std. Ded. {formatINR(rule.oldRegime.standardDeduction)} · Rebate up to {formatINR(rule.oldRegime.rebate87ALimit)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="text-left pb-2 font-medium">Taxable Income Slab</th>
                    <th className="text-right pb-2 font-medium">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {rule.oldRegime.slabsByAge.below_60.map((slab, idx) => {
                    const prev = idx === 0 ? 0 : rule.oldRegime.slabsByAge.below_60[idx - 1].upto ?? 0;
                    const range =
                      slab.upto === null
                        ? `Above ${formatINR(prev)}`
                        : idx === 0
                        ? `Up to ${formatINR(slab.upto)}`
                        : `${formatINR(prev + 1)} – ${formatINR(slab.upto)}`;
                    return (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 text-slate-700 dark:text-slate-300 tabular-nums">{range}</td>
                        <td className="py-2.5 text-right font-mono font-medium text-slate-900 dark:text-white tabular-nums">
                          {slab.rate === 0 ? 'Nil' : `${Math.round(slab.rate * 100)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Higher basic exemption applies for Senior Citizens aged 60–79 (₹3,00,000) and Super Senior Citizens aged 80+ (₹5,00,000). Health &amp; Education Cess of 4% applies under both regimes.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
