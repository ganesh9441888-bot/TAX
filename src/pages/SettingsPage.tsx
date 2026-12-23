import React, { useState } from 'react';
import { Loader2, Moon, Sun, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { FINANCIAL_YEAR_OPTIONS, getTaxRule, type FinancialYearId, type TaxRegime } from '../lib/taxRules.ts';
import { formatINR } from '../lib/formatters.ts';

export function SettingsPage() {
  const {
    user,
    profile,
    isSampleAccount,
    financialYear,
    setFinancialYear,
    theme,
    setTheme,
    updateProfile,
    logout,
    notify,
  } = useApp();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const rule = getTaxRule(financialYear);

  const handleDefaultFy = async (fy: FinancialYearId) => {
    setFinancialYear(fy);
    if (user) {
      try {
        await updateProfile({ preferredFy: fy });
        notify(`Default financial year set to FY ${fy}.`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to save preference.', 'error');
      }
    }
  };

  const handleDefaultRegime = async (reg: TaxRegime) => {
    if (!user) return;
    try {
      await updateProfile({ preferredRegime: reg });
      notify(`Preferred regime updated to ${reg === 'new' ? 'New' : 'Old'} Regime.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save preference.', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await apiRequest('/api/account', { method: 'DELETE' });
      await logout();
      notify('Your account and all saved tax records were deleted.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete account.', 'error');
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
          Settings &amp; Tax Rules Configuration
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Manage appearance, default assessment year preferences, and inspect the official statutory tax rules powering the engine.
        </p>
      </div>

      {/* Appearance & Preferences */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Appearance Theme
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose between crisp Light mode and low-glare Dark mode.
            </p>
          </div>
          <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 w-fit">
            <button
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                theme === 'dark'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
              Default Financial Year
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Applied automatically whenever you open the dashboard or calculator.
            </p>
          </div>
          <select
            value={financialYear}
            onChange={(e) => handleDefaultFy(e.target.value as FinancialYearId)}
            className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100 w-fit"
          >
            {FINANCIAL_YEAR_OPTIONS.map((fy) => (
              <option key={fy} value={fy}>
                FY {fy}
              </option>
            ))}
          </select>
        </div>

        {user && profile && (
          <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
                Preferred Tax Regime
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Used as the default selection on exported reports.
              </p>
            </div>
            <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
              <button
                onClick={() => handleDefaultRegime('new')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium ${
                  profile.preferredRegime === 'new'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                New Regime
              </button>
              <button
                onClick={() => handleDefaultRegime('old')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium ${
                  profile.preferredRegime === 'old'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Old Regime
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Active Configurable Tax Rules Inspector */}
      <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div>
          <h3 className="font-display font-semibold text-base text-slate-900 dark:text-white">
            Configured Statutory Rules — {rule.label}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {rule.legislation} · Source: {rule.sourceRef}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {[
            ['Standard Deduction (New Regime)', formatINR(rule.newRegime.standardDeduction)],
            ['Standard Deduction (Old Regime)', formatINR(rule.oldRegime.standardDeduction)],
            ['Section 87A Rebate Ceiling (New)', formatINR(rule.newRegime.rebate87ALimit)],
            ['Max 87A Rebate Amount (New)', formatINR(rule.newRegime.rebate87AMax)],
            ['Section 87A Rebate Ceiling (Old)', formatINR(rule.oldRegime.rebate87ALimit)],
            ['Employer NPS 80CCD(2) Cap (New)', `${Math.round(rule.newRegime.employerNpsPercentPrivate * 100)}% of Basic+DA`],
            ['Section 80C Limit (Old)', formatINR(rule.oldRegime.deductionLimits.section80C)],
            ['Health & Education Cess', `${Math.round(rule.cessRate * 100)}%`],
          ].map(([k, v]) => (
            <div
              key={k}
              className="px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-3"
            >
              <span className="text-slate-600 dark:text-slate-400">{k}</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {v}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          All slabs, rebate thresholds, surcharge rates, and deduction ceilings are stored centrally in the configurable tax rules registry so future Union Budget revisions can be updated in one place.
        </p>
      </section>

      {/* Danger Zone */}
      {user && !isSampleAccount && (
        <section className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/70 space-y-3">
          <h3 className="font-display font-semibold text-sm text-red-700 dark:text-red-400">
            Delete Account
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Permanently remove your profile, income entries, saved calculations, tax reports, and chat history from the database.
          </p>
          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-red-300 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete My Account
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                onClick={handleDeleteAccount}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Confirm Permanent Deletion
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
