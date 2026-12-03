# Ledgerly P&L Management System

A local development P&L application with a React/Vite interface, an Express REST API, and MongoDB persistence. Accrual and Actual entries use separate MongoDB collections and are calculated independently.

## Requirements

- Node.js 20 or newer
- MongoDB Community Server or another MongoDB URI
- npm

## Setup

1. Copy `Backend/.env.example` to `Backend/.env` and update `MONGODB_URI` if your local MongoDB uses a different connection string.
2. Copy `Frontend/.env.example` to `Frontend/.env` if the API is not at `http://localhost:5000/api`.
3. Install dependencies:

   ```powershell
   npm install --prefix Backend
   npm install --prefix Frontend
   ```

4. Start MongoDB.
5. Add the workbook companies, P&L categories and LKR setting:

   ```powershell
   npm run seed
   ```

   This adds the company names from the workbook's `COMPANIES` tab and the detailed line categories from its `P&L` tab. The workbook has no company codes, so new companies receive internal codes such as `WB-001`; existing companies are left unchanged. It does not create accounts or account mappings.

6. Build the web app:

   ```powershell
   npm run build
   ```

7. Start the API and open the app:

   ```powershell
   .\Start-Ledgerly.cmd
   ```

   This starts the API and the built web app in minimized windows, then opens Ledgerly at <http://localhost:5173>. MongoDB must be running first. The API health route is <http://localhost:5000/api/health>.

## Install on a desktop

Ledgerly can be installed as a Progressive Web App (PWA) in Chrome or Microsoft Edge. Start it with `Start-Ledgerly.cmd`, select **Install app** in the top bar, and follow the browser prompt. If the prompt does not appear, use the browser menu instructions shown by the button. This adds Ledgerly to the desktop and app launcher.

Keep Node.js and MongoDB installed. After restarting Windows, run `Start-Ledgerly.cmd` to start the local API and app server before opening the installed Ledgerly shortcut. Your financial data stays in the configured MongoDB database.

## Source workbook

The P&L screen follows the field labels in the workbook's `P&L` tab. Choose a company, financial year and month, then lock those details and enter ACC and ACT values on the same page. This screen lock holds the chosen company and period while entering values; it does not close the accounting period. The workbook provides labels but no formulas, so the app calculates the standard subtotals: actual sales less discount, net sales after VAT and SSCL, gross profit after COG, operating profit after operating expenses, and profit after the listed finance costs. Percentage rows use the corresponding sales or net income value as their denominator. The `npm run seed` command adds the workbook company names and P&L categories.

## Financial data rules

- Accrual records are stored in `accrualentries`; Actual records are stored in `actualentries`.
- Each company, financial year, month and account identity has one editable total in each entry type. An account identity is its linked account, account code, or category plus description when no account code is present. Existing records are included in company totals.
- New bulk entry and import calls reject duplicate account lines instead of replacing saved records. Existing entries are changed through the explicit edit action/API.
- Amounts are stored as MongoDB `Decimal128` and validated to two decimal places. P&L aggregation uses MongoDB decimal sums; statement arithmetic uses integer cents.
- Cost and expense amounts are entered as positive values for the standard P&L formulas. Negative values remain available for credits or corrections.
- A financial year can be `YYYY`, `YYYY-YY`, `YYYY/YYYY`, or a four-digit range after the separator. Closing an existing period blocks entry edits and imports until it is reopened.
- Currency defaults to LKR and is configurable in Settings.

## Main API routes

The API returns `{ success, data, meta? }` on success and `{ success: false, message, details? }` on errors.

- `/api/companies`, `/api/account-categories`, `/api/accounts`
- `/api/accruals`, `/api/actuals` (CRUD and `/bulk`)
- `/api/financial-periods`, `/api/settings`
- `/api/dashboard`, `/api/pnl`, `/api/pnl/entries`, `/api/pnl/details`, `/api/reports`
- `/api/reports/financial-years`, `/api/reports/comparison`
- `/api/import/preview`, `/api/import/confirm`
- `/api/export/:kind`, `/api/export/pnl`, `/api/export/template/:kind`

List endpoints accept `page`, `limit`, `search`, plus the relevant company, category and period filters. `limit` is capped at 100 for regular list endpoints and bulk entry/import accepts up to 500 rows.

The Reports page includes MoM, YoY, accumulated year-to-date and Actual-versus-Accrual variation views. MoM compares with the previous period, including the prior financial year's last month when the selected month is January. YoY compares the same month across financial years. Accumulated views compare year-to-date totals through the selected month. Variations are calculated with integer cents; percentage rows show percentage-point changes, and percentage changes are omitted for zero comparison amounts. Other percentage changes use `(current - comparison) / comparison`.

## Authentication extension point

Sign-in is not enabled. The backend includes a pass-through middleware location for future JWT verification and audit fields on entries. The frontend has an identity context that can be connected to a real authentication flow later; there are no demo credentials or simulated sign-in.

## Development checks

```powershell
npm run build
npm test
```

The automated checks cover the API health route, exact-cent statement calculations, and the separate accrual/actual collections. Full persistence checks require a running MongoDB instance.
