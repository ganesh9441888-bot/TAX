# AI Smart Tax Planner & Optimizer

A full-stack Indian income tax planning and optimization web application built with **React**, **Tailwind CSS**, **Recharts**, **Node.js (Express)**, **SQLite (`better-sqlite3`)**, **jsPDF**, and **Gemini (`@google/genai` server-side Interactions API)**.

## Key Features

- **User Authentication & Profile Management**: Registration, login, logout, salted `scrypt` password hashing, revocable SQLite sessions (`HttpOnly; Secure; SameSite=None; Partitioned` cookie + in-memory Bearer token), password update, and a one-click sample taxpayer profile (`Arjun Mehta`).
- **Dashboard**: Interactive Recharts visualizations (Old vs New comparison, income composition, slab-wise tax breakdown), KPI strip, tax planning summary, and saved calculation history.
- **Income Tax Calculator**: Salary, Basic/DA, HRA (auto-calculated u/s 10(13A) for metro/non-metro), exempt allowances, professional tax, business income, let-out rental property (30% NAV deduction + municipal taxes + loan interest), self-occupied home loan interest u/s 24(b), savings/FD interest, and Chapter VI-A deductions (`80C`, `80CCD(1B)`, `80CCD(2)`, `80D`, `80E`, `80G`, `80TTA/80TTB`).
- **Old vs New Tax Regime Comparison**: Complete side-by-side calculation sheet, Section 87A rebate + marginal relief, surcharge + marginal relief, 4% Health & Education Cess, rounding u/s 288A/288B, and interactive break-even deduction slider.
- **Tax Optimization Engine**: Personalized headroom analysis distinguishing Old-Regime-only provisions from New-Regime-eligible employer NPS (`80CCD(2)` up to 14%), with exact tax-saving estimates and one-click apply.
- **AI Tax Assistant**: Server-side Gemini (`gemini-helium`) chatbot grounded in the authenticated user's exact tax calculation and deductions, with persistent SQLite chat history and disclaimers.
- **Tax Reports**: Archive reports in SQLite and export multi-page downloadable PDF reports with `jsPDF` + `jspdf-autotable`.
- **Light & Dark Mode**: Synchronized Tailwind v4 `.dark` theme switch persisted per account.

## Configurable Indian Tax Rules

Rules are centralized in `src/lib/taxRules.ts` and cover:
- **FY 2026-27** (*Tax Year 2026-27*, Income Tax Act, 2025 & Union Budget 2026)
- **FY 2025-26** (*AY 2026-27*, Income-tax Act, 1961 & Finance Act, 2025)
- **FY 2024-25** (*AY 2025-26*, Income-tax Act, 1961 & Finance (No. 2) Act, 2024)

## Database Schema (SQLite)

Initialized automatically at startup in `data/smarttax.sqlite` (override via `SQLITE_DB_PATH`):
- `users`
- `sessions`
- `user_profiles`
- `income_details`
- `deductions`
- `tax_calculations`
- `tax_reports`
- `chat_history`

## Environment Variables

Copy `.env.example` to `.env` and configure:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
SQLITE_DB_PATH="./data/smarttax.sqlite"
```

## Local Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Start development server (Express API + Vite SPA on port 3000)
npm run dev

# 3. Build production frontend bundle
npm run build

# 4. Run TypeScript type check
npm run lint

# 5. Start production server (Node 22+)
NODE_ENV=production npm start
```

## Testing Checklist

1. **Authentication**: Register a new account or click **Try Sample Account** to explore pre-populated data across FY 2024-25, FY 2025-26, and FY 2026-27.
2. **Tax Calculation**: Enter salary up to `₹12,75,000` for FY 2026-27 salaried taxpayer with zero other income — verify New Tax Regime evaluates to `₹0` tax after `₹75,000` standard deduction and Section 87A rebate.
3. **Regime Comparison**: Add `₹1,50,000` in 80C, `₹50,000` in 80CCD(1B), `₹50,000` in 80D, and HRA/home loan interest — verify the break-even simulator and winner banner update dynamically.
4. **PDF Generation**: Open **Tax Reports** (or click **Export PDF** on Dashboard/Calculator) and verify a crisp 2-page PDF downloads.
5. **AI Assistant**: Ask *"Which tax regime is better for me?"* with `GEMINI_API_KEY` set on the server and verify responses persist after refresh.

## Disclaimer

This application provides educational tax-planning estimates aligned with official Income Tax Department guidelines. Verify final Income Tax Return (ITR) filings with a qualified Chartered Accountant or the official portal (`incometax.gov.in`).
