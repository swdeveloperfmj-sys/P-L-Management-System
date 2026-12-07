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
5. Add the workbook companies, P&L categories, CRS/KCC common expense allocation rules and LKR setting:

   ```powershell
   npm run seed --prefix Backend
   ```

   This adds the company names from the workbook's `COMPANIES` tab, the detailed line categories from its `P&L` tab, and the initial CRS/KCC sub-company allocation percentages. The workbook has no company codes, so new companies receive internal codes such as `WB-001`; existing company records and detailed allocation rules are preserved. It does not create accounts or account mappings.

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

The P&L screen follows the field labels in the workbook's `P&L` tab. Choose a company, financial year and month, then lock those details and enter ACC and ACT values on the same page. This screen lock holds the chosen company and period while entering values; it does not close the accounting period. The workbook provides labels but no formulas, so the app calculates the standard subtotals: actual sales less discount, net sales after VAT and SSCL, gross profit after COG, operating profit after operating expenses, and profit after the listed finance costs. Percentage rows use the corresponding sales or net income value as their denominator. The `npm run seed --prefix Backend` command adds the workbook company names and P&L categories.

The Common Expenses page keeps allocation rules for each main location and company target. A target can be a sub-company (SB Class) or company-wide when no sub-company is selected. A main location such as CRS or KCC can have multiple targets, each assigned a percentage, and must total 100%. Initial CRS percentages are CRS TURRET 15%, CRS GMT 15%, CRS SERVICE CENTRE 5%, CRS-JL 25%, CRS OFFICE 13.30%, and CRS BENETTON 26.70%; KCC percentages are KCC BENETTON 60% and KCC GMT 40%. `npm run seed --prefix Backend` adds these defaults and converts older company-only CRS/KCC rules to the detailed table values; later runs preserve saved detailed percentages. When posting a common expense, choose its P&L expense category and enter the total. The app stores the total and percentage snapshot, then creates an Actual or Predicted entry for each selected target under that category. The posting month is set to the current calendar month. The P&L Statement includes sub-company entries for the matching company and sub-company, or company-wide entries when Company-wide (no sub-company) is selected. Its displayed totals are prefilled from all matching entries. Allocation amounts are rounded to cents so their sum equals the entered total. Editing a rule affects later allocations; editing a posted allocation's total recalculates its target amounts using the percentages saved with that allocation and updates its linked P&L entries. Allocations in a closed financial period must be reopened before they can be edited or removed. The allocation source total is not separately included in P&L totals.

The Employees & Salaries page imports employee roster details from `.xls` or `.xlsx` files, lets employees be assigned to companies and sub-companies, and accepts salary amounts in a separate spreadsheet. The roster import only keeps employee number, EPF number, name, department, location, cost centre and designation; bank and account columns are not stored. New roster rows remain unassigned until edited or selected for bulk assignment. Salary files need an `EPF No` (recommended) or `Name` column and a `Salary Amount` column. The preview reports unmatched, ambiguous, duplicate and unassigned rows; only ready rows are posted to the `Salaries` operating-expense category as Actual or Predicted entries for the chosen period. One salary upload is allowed per period and entry type. An upload can be removed and replaced while its period is open; linked P&L entries are managed with the batch.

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
- `/api/common-expenses/rules`, `/api/common-expenses/allocate`, `/api/common-expenses/allocations`
- `/api/employees`, `/api/employees/import/preview`, `/api/employees/import/confirm`
- `/api/employees/salaries/preview`, `/api/employees/salaries/confirm`, `/api/employees/salaries/batches`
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
