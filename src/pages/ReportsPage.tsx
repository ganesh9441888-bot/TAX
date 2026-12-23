import React, { useEffect, useState } from 'react';
import { FileDown, FilePlus2, FileText, Loader2, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { FullTaxComparison } from '../lib/taxEngine.ts';
import { formatDateTime, formatINR } from '../lib/formatters.ts';
import { downloadTaxReportPdf } from '../lib/pdfGenerator.ts';

interface SavedReport {
  id: string;
  calculationId: string | null;
  financialYear: string;
  reportTitle: string;
  reportType: string;
  summary: FullTaxComparison;
  createdAt: string;
}

export function ReportsPage() {
  const { user, profile, financialYear, comparison, openAuthModal, notify } = useApp();
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [reportType, setReportType] = useState<'comprehensive' | 'comparison' | 'optimization'>('comprehensive');
  const [selectedReport, setSelectedReport] = useState<SavedReport | null>(null);

  const fetchReports = () => {
    if (!user) {
      setReports([]);
      return;
    }
    setLoading(true);
    apiRequest<{ reports: SavedReport[] }>('/api/reports')
      .then((res) => {
        setReports(res.reports);
        if (!selectedReport && res.reports.length > 0) {
          setSelectedReport(res.reports[0]);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleGenerate = async () => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    setGenerating(true);
    try {
      const res = await apiRequest<{ report: SavedReport }>('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ financialYear, reportType }),
      });
      setReports((prev) => [res.report, ...prev]);
      setSelectedReport(res.report);
      notify('Tax report saved to your account.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to generate report.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/reports/${id}`, { method: 'DELETE' });
      setReports((prev) => prev.filter((r) => r.id !== id));
      if (selectedReport?.id === id) setSelectedReport(null);
      notify('Report deleted.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete report.', 'error');
    }
  };

  const activeSummary = selectedReport?.summary ?? comparison;
  const activeTitle = selectedReport?.reportTitle ?? `Live Summary — FY ${financialYear}`;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generate, archive, and export downloadable PDF tax reports
          </p>
          <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white mt-1">
            Tax Reports
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={reportType}
            onChange={(e) =>
              setReportType(e.target.value as 'comprehensive' | 'comparison' | 'optimization')
            }
            aria-label="Report type"
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100"
          >
            <option value="comprehensive">Comprehensive Summary</option>
            <option value="comparison">Regime Comparison</option>
            <option value="optimization">Optimization Plan</option>
          </select>

          <button
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
          >
            {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
            Generate &amp; Save Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Saved Reports List */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Saved Reports
            </h3>
          </div>
          {!user ? (
            <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
              Sign in to archive reports. You can still download a live PDF preview on the right.
            </div>
          ) : loading ? (
            <div className="p-5 text-xs text-slate-500 dark:text-slate-400">Loading reports…</div>
          ) : reports.length === 0 ? (
            <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
              No archived reports yet. Click Generate &amp; Save Report to create one.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
              {reports.map((rep) => {
                const active = selectedReport?.id === rep.id;
                return (
                  <div
                    key={rep.id}
                    className={`px-5 py-3.5 flex items-start justify-between gap-2 transition-colors ${
                      active ? 'bg-blue-50/70 dark:bg-blue-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <button
                      onClick={() => setSelectedReport(rep)}
                      className="text-left min-w-0 flex-1"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {rep.reportTitle}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        FY {rep.financialYear} · {formatDateTime(rep.createdAt)}
                      </p>
                    </button>
                    <button
                      onClick={() => handleDelete(rep.id)}
                      aria-label={`Delete ${rep.reportTitle}`}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Report Preview Panel */}
        <div className="lg:col-span-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white truncate">
                  {activeTitle}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeSummary.assessmentYearLabel} · {activeSummary.legislation}
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                downloadTaxReportPdf(
                  activeSummary,
                  profile?.fullName || 'Taxpayer',
                  activeTitle,
                  profile?.panMasked
                );
                notify('PDF report downloaded.', 'success');
              }}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <p className="text-xs text-slate-500 dark:text-slate-400">Old Regime Tax</p>
                <p className="font-mono font-semibold text-lg text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatINR(activeSummary.oldRegime.totalTax)}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                <p className="text-xs text-slate-500 dark:text-slate-400">New Regime Tax</p>
                <p className="font-mono font-semibold text-lg text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatINR(activeSummary.newRegime.totalTax)}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40">
                <p className="text-xs text-emerald-800 dark:text-emerald-300">Estimated Savings</p>
                <p className="font-mono font-semibold text-lg text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                  {formatINR(activeSummary.annualSavings)}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                Executive Summary
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeSummary.explanation}
              </p>
            </div>

            <div>
              <h4 className="font-display font-semibold text-sm text-slate-900 dark:text-white mb-2.5">
                Income &amp; Deduction Breakdown
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                      <th className="text-left pb-2 font-medium">Line Item</th>
                      <th className="text-right pb-2 font-medium">Old Regime</th>
                      <th className="text-right pb-2 font-medium">New Regime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {[
                      ['Gross Annual Income', activeSummary.oldRegime.grossIncomeBeforeExemptions, activeSummary.newRegime.grossIncomeBeforeExemptions],
                      ['HRA Exemption', activeSummary.oldRegime.hraExemption, 0],
                      ['Standard Deduction', activeSummary.oldRegime.standardDeduction, activeSummary.newRegime.standardDeduction],
                      ['Chapter VI-A Deductions', activeSummary.oldRegime.totalChapterVIADeductions, activeSummary.newRegime.totalChapterVIADeductions],
                      ['Net Taxable Income', activeSummary.oldRegime.taxableIncome, activeSummary.newRegime.taxableIncome],
                      ['Section 87A Rebate & Relief', activeSummary.oldRegime.rebate87A + activeSummary.oldRegime.marginalRelief87A, activeSummary.newRegime.rebate87A + activeSummary.newRegime.marginalRelief87A],
                      ['Health & Education Cess (4%)', activeSummary.oldRegime.healthEducationCess, activeSummary.newRegime.healthEducationCess],
                      ['Final Tax Liability', activeSummary.oldRegime.totalTax, activeSummary.newRegime.totalTax],
                    ].map(([lbl, oldVal, newVal]) => (
                      <tr key={String(lbl)}>
                        <td className="py-2 text-slate-700 dark:text-slate-300">{lbl}</td>
                        <td className="py-2 text-right font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatINR(Number(oldVal))}
                        </td>
                        <td className="py-2 text-right font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatINR(Number(newVal))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
