import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import {
  compareTaxRegimes,
  DEFAULT_DEDUCTIONS_INPUT,
  DEFAULT_INCOME_INPUT,
  type DeductionsInput,
  type FullTaxComparison,
  type IncomeInput,
} from '../lib/taxEngine.ts';
import type { AgeCategory, EmploymentType, FinancialYearId, TaxRegime } from '../lib/taxRules.ts';

export type PageRoute =
  | 'home'
  | 'dashboard'
  | 'calculator'
  | 'comparison'
  | 'optimization'
  | 'assistant'
  | 'reports'
  | 'profile'
  | 'settings';

export interface UserAccount {
  id: string;
  email: string;
  role: string;
}

export interface UserProfile {
  userId: string;
  email: string;
  fullName: string;
  panMasked: string;
  ageCategory: AgeCategory;
  employmentType: EmploymentType;
  isResident: boolean;
  cityType: 'metro' | 'non_metro';
  preferredFy: FinancialYearId;
  preferredRegime: TaxRegime;
  themePreference: 'light' | 'dark';
  avatarUrl: string;
  updatedAt: string;
}

export interface ToastNotice {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  page: PageRoute;
  setPage: (p: PageRoute) => void;
  authLoading: boolean;
  user: UserAccount | null;
  profile: UserProfile | null;
  isSampleAccount: boolean;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register';
  openAuthModal: (mode?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  financialYear: FinancialYearId;
  setFinancialYear: (fy: FinancialYearId) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  setTheme: (next: 'light' | 'dark') => void;
  income: IncomeInput;
  deductions: DeductionsInput;
  setIncome: React.Dispatch<React.SetStateAction<IncomeInput>>;
  setDeductions: React.Dispatch<React.SetStateAction<DeductionsInput>>;
  comparison: FullTaxComparison;
  taxDataLoading: boolean;
  saveTaxData: (overrideIncome?: IncomeInput, overrideDeductions?: DeductionsInput) => Promise<void>;
  refreshTaxData: (targetFy?: FinancialYearId) => Promise<void>;
  toasts: ToastNotice[];
  notify: (message: string, type?: ToastNotice['type']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const GUEST_DEFAULT_INCOME: IncomeInput = {
  annualSalary: 1200000,
  basicSalary: 650000,
  da: 0,
  hraReceived: 300000,
  rentPaid: 280000,
  isMetro: true,
  otherAllowances: 150000,
  exemptAllowances: 0,
  businessIncome: 0,
  rentalIncome: 0,
  municipalTaxesPaid: 0,
  letOutLoanInterest: 0,
  selfOccupiedLoanInterest: 0,
  savingsInterest: 15000,
  fdOtherInterest: 25000,
  otherIncome: 0,
  professionalTax: 2400,
};

const GUEST_DEFAULT_DEDUCTIONS: DeductionsInput = {
  section80C: 100000,
  section80CCD1B: 0,
  section80CCD2: 0,
  section80DSelf: 20000,
  section80DParents: 0,
  parentsAreSenior: false,
  section80E: 0,
  section80G: 0,
  section80TTATTB: 10000,
  otherDeductions: 0,
};

function readInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem('smarttax_theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [page, setPage] = useState<PageRoute>('home');
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSampleAccount, setIsSampleAccount] = useState(false);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  const [financialYear, setFinancialYearState] = useState<FinancialYearId>('2026-27');
  const [theme, setThemeState] = useState<'light' | 'dark'>(readInitialTheme);

  const [income, setIncome] = useState<IncomeInput>(GUEST_DEFAULT_INCOME);
  const [deductions, setDeductions] = useState<DeductionsInput>(GUEST_DEFAULT_DEDUCTIONS);
  const [taxDataLoading, setTaxDataLoading] = useState(false);

  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const notify = useCallback((message: string, type: ToastNotice['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('smarttax_theme', theme);
  }, [theme]);

  const setTheme = useCallback(
    (next: 'light' | 'dark') => {
      setThemeState(next);
      if (user) {
        apiRequest<{ profile: UserProfile }>('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({ themePreference: next }),
        })
          .then((res) => setProfile(res.profile))
          .catch(() => {});
      }
    },
    [user]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  const refreshTaxData = useCallback(
    async (targetFy?: FinancialYearId) => {
      const fy = targetFy ?? financialYear;
      if (!user) return;
      setTaxDataLoading(true);
      try {
        const res = await apiRequest<{
          financialYear: FinancialYearId;
          income: IncomeInput;
          deductions: DeductionsInput;
        }>(`/api/tax-data/${fy}`);
        setIncome(res.income);
        setDeductions(res.deductions);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Unable to load tax data.', 'error');
      } finally {
        setTaxDataLoading(false);
      }
    },
    [financialYear, user, notify]
  );

  // Restore existing cookie session on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{
          authenticated: boolean;
          user: UserAccount | null;
          profile: UserProfile | null;
          isSampleAccount?: boolean;
        }>('/api/auth/me');
        if (!active) return;
        if (res.authenticated && res.user && res.profile) {
          setUser(res.user);
          setProfile(res.profile);
          setIsSampleAccount(Boolean(res.isSampleAccount));
          setFinancialYearState(res.profile.preferredFy || '2026-27');
          if (res.profile.themePreference === 'dark' || res.profile.themePreference === 'light') {
            setThemeState(res.profile.themePreference);
          }
          const taxRes = await apiRequest<{ income: IncomeInput; deductions: DeductionsInput }>(
            `/api/tax-data/${res.profile.preferredFy || '2026-27'}`
          );
          if (!active) return;
          setIncome(taxRes.income);
          setDeductions(taxRes.deductions);
        }
      } catch {
        // Stay in guest preview mode quietly
      } finally {
        if (active) setAuthLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const hydrateAfterAuth = useCallback(
    async (res: { token: string; user: UserAccount; profile: UserProfile; isSampleAccount?: boolean }) => {
      setAuthToken(res.token);
      setUser(res.user);
      setProfile(res.profile);
      setIsSampleAccount(Boolean(res.isSampleAccount));
      const fy = res.profile.preferredFy || '2026-27';
      setFinancialYearState(fy);
      if (res.profile.themePreference === 'dark' || res.profile.themePreference === 'light') {
        setThemeState(res.profile.themePreference);
      }
      setAuthModalOpen(false);

      const taxRes = await apiRequest<{ income: IncomeInput; deductions: DeductionsInput }>(
        `/api/tax-data/${fy}`
      );
      setIncome(taxRes.income);
      setDeductions(taxRes.deductions);
    },
    []
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{ token: string; user: UserAccount; profile: UserProfile }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }
      );
      await hydrateAfterAuth(res);
      setPage('dashboard');
      notify(`Welcome back, ${res.profile.fullName}.`, 'success');
    },
    [hydrateAfterAuth, notify]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string) => {
      const res = await apiRequest<{ token: string; user: UserAccount; profile: UserProfile }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password }),
        }
      );
      await hydrateAfterAuth(res);
      setPage('calculator');
      notify('Account created! Enter your income details to get started.', 'success');
    },
    [hydrateAfterAuth, notify]
  );

  const loginDemo = useCallback(async () => {
    const res = await apiRequest<{
      token: string;
      user: UserAccount;
      profile: UserProfile;
      isSampleAccount: boolean;
    }>('/api/auth/demo', { method: 'POST' });
    await hydrateAfterAuth(res);
    setPage('dashboard');
    notify('Loaded sample taxpayer profile (Arjun Mehta).', 'success');
  }, [hydrateAfterAuth, notify]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setAuthToken(null);
    setUser(null);
    setProfile(null);
    setIsSampleAccount(false);
    setIncome(DEFAULT_INCOME_INPUT);
    setDeductions(DEFAULT_DEDUCTIONS_INPUT);
    setIncome(GUEST_DEFAULT_INCOME);
    setDeductions(GUEST_DEFAULT_DEDUCTIONS);
    setPage('home');
    notify('You have been signed out.', 'info');
  }, [notify]);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      const res = await apiRequest<{ profile: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      setProfile(res.profile);
      if (patch.preferredFy) {
        setFinancialYearState(patch.preferredFy);
        await refreshTaxData(patch.preferredFy);
      }
      if (patch.themePreference) {
        setThemeState(patch.themePreference);
      }
    },
    [refreshTaxData]
  );

  const setFinancialYear = useCallback(
    (fy: FinancialYearId) => {
      setFinancialYearState(fy);
      if (user) {
        refreshTaxData(fy);
      }
    },
    [user, refreshTaxData]
  );

  const saveTaxData = useCallback(
    async (overrideIncome?: IncomeInput, overrideDeductions?: DeductionsInput) => {
      if (!user) {
        notify('Sign in or create an account to save your tax plan.', 'info');
        setAuthModalMode('register');
        setAuthModalOpen(true);
        return;
      }
      const nextInc = overrideIncome ?? income;
      const nextDed = overrideDeductions ?? deductions;
      const res = await apiRequest<{
        income: IncomeInput;
        deductions: DeductionsInput;
      }>(`/api/tax-data/${financialYear}`, {
        method: 'PUT',
        body: JSON.stringify({ income: nextInc, deductions: nextDed }),
      });
      setIncome(res.income);
      setDeductions(res.deductions);
    },
    [user, financialYear, income, deductions, notify]
  );

  const comparison = useMemo<FullTaxComparison>(() => {
    return compareTaxRegimes(financialYear, income, deductions, {
      ageCategory: profile?.ageCategory ?? 'below_60',
      employmentType: profile?.employmentType ?? 'salaried_private',
      isResident: profile?.isResident ?? true,
    });
  }, [financialYear, income, deductions, profile]);

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      page,
      setPage,
      authLoading,
      user,
      profile,
      isSampleAccount,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      login,
      register,
      loginDemo,
      logout,
      updateProfile,
      financialYear,
      setFinancialYear,
      theme,
      toggleTheme,
      setTheme,
      income,
      deductions,
      setIncome,
      setDeductions,
      comparison,
      taxDataLoading,
      saveTaxData,
      refreshTaxData,
      toasts,
      notify,
      dismissToast,
    }),
    [
      page,
      authLoading,
      user,
      profile,
      isSampleAccount,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      login,
      register,
      loginDemo,
      logout,
      updateProfile,
      financialYear,
      setFinancialYear,
      theme,
      toggleTheme,
      setTheme,
      income,
      deductions,
      comparison,
      taxDataLoading,
      saveTaxData,
      refreshTaxData,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
