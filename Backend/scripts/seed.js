import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/database.js';
import AccountCategory from '../src/models/AccountCategory.js';
import Company from '../src/models/Company.js';
import Setting from '../src/models/Setting.js';

await connectDatabase();
const defaults = [
  { code: 'REV', name: 'Revenue', statementGroup: 'revenue', sortOrder: 10 },
  { code: 'COS', name: 'Cost of Sales', statementGroup: 'cost_of_sales', sortOrder: 20 },
  { code: 'OPEX', name: 'Operating Expenses', statementGroup: 'operating_expense', sortOrder: 30 },
  { code: 'OINC', name: 'Other Income', statementGroup: 'other_income', sortOrder: 40 },
  { code: 'OEXP', name: 'Other Expenses', statementGroup: 'other_expense', sortOrder: 50 }
];
const administration = [
  'Audit Expenses', 'Cleaning & Janitorial Expenses', 'Electricity', 'Computer Maintenance', 'EPF 12%', 'ETF 3%',
  'Insurance Expense', 'Meal Expenses', 'Office Equipment Repair & Maint', 'Office Equipmentt Maintenance',
  'Office /Shoroom Maintenance', 'Printing & Stationery', 'Rent Expenses', 'GTO Expenses', 'Salaries', 'Over Time',
  'Security Charges', 'Staff Allowance', 'Contract Wages', 'Staff Welfare', 'Telephone, Email & Internert',
  'Water Charges', 'Courier Charges', 'Office Maintenance', 'Good  Repair Expenses', 'Travelling', 'Postage',
  'Subscription and Renewal Fees', 'Medical Exopenses', 'Foreign Travelling and Accomm', 'Legal Fees & Stamp Duty',
  'Other Expenses', 'Audit expenses', 'Consultancy Fees', 'Fuel -Electricity', 'Entertainment & Refreshment',
  'Labour Charges', 'Brokerage Fees', 'Advertisement - Recrruitment', 'Training &  Accommodation', 'Secratarial Charges'
].map((name) => ({ name, statementGroup: 'operating_expense' }));
const templateCategories = [
  { name: 'SALES @ MRP', statementGroup: 'revenue' },
  { name: 'DISCOUNT', statementGroup: 'other_expense' },
  { name: 'VAT', statementGroup: 'other_expense' },
  { name: 'SSCL', statementGroup: 'other_expense' },
  { name: 'COG', statementGroup: 'cost_of_sales' },
  ...administration,
  { name: 'Bank Commission & Charges', statementGroup: 'operating_expense' },
  ...[
    'Sales Com~n, Target & Agent Inc', 'Advertisement & Sales Promotion', 'Packing Materials', 'Donation',
    'Vehicle License & Insurance', 'Vehicle Maintenance - Fuel', 'Vehicle Maintenance - Services', 'Sales Expenses',
    'Uniforms', 'Transport', 'Shared Expenses'
  ].map((name) => ({ name, statementGroup: 'operating_expense' })),
  ...['Loan Interst - Accrude', 'Interest on Loans', 'Finance Cost - Non Operation'].map((name) => ({ name, statementGroup: 'other_expense' }))
].map((item, index) => ({ code: `PNL-${String(index + 1).padStart(3, '0')}`, ...item, sortOrder: 100 + index }));
const workbookCompanies = [
  'GMT WATCHES (PVT) LTD', 'TURRET LUXURY (PVT) LTD', 'DOTLINK INTERNATIONAL (PVT) LTD',
  'URBAN GO (PVT) LTD', 'URBAN TRENDZ (PVT) LTD', 'JOCKY SL', 'NA',
  'ROYAL LANKA AGENCIES (PVT) LTD', 'JEWEL LAUREL (PVT) LTD', 'COSOLIDATE'
].map((name, index) => ({ code: `WB-${String(index + 1).padStart(3, '0')}`, name, currency: 'LKR' }));
for (const item of [...defaults, ...templateCategories]) await AccountCategory.updateOne({ code: item.code }, { $setOnInsert: item }, { upsert: true });
for (const company of workbookCompanies) {
  if (await Company.exists({ name: company.name })) continue;
  let code = company.code;
  let suffix = 1;
  while (await Company.exists({ code })) code = `${company.code}-${suffix++}`;
  await Company.create({ ...company, code });
}
await Setting.updateOne({ key: 'currency' }, { $setOnInsert: { key: 'currency', value: 'LKR', description: 'Default display currency' } }, { upsert: true });
console.log('Workbook companies, P&L categories and currency setting are ready. Existing company records were left unchanged.');
await mongoose.disconnect();
