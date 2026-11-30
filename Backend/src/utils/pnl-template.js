const administration = [
  'Audit Expenses', 'Cleaning & Janitorial Expenses', 'Electricity', 'Computer Maintenance', 'EPF 12%', 'ETF 3%',
  'Insurance Expense', 'Meal Expenses', 'Office Equipment Repair & Maint', 'Office Equipmentt Maintenance',
  'Office /Shoroom Maintenance', 'Printing & Stationery', 'Rent Expenses', 'GTO Expenses', 'Salaries', 'Over Time',
  'Security Charges', 'Staff Allowance', 'Contract Wages', 'Staff Welfare', 'Telephone, Email & Internert',
  'Water Charges', 'Courier Charges', 'Office Maintenance', 'Good  Repair Expenses', 'Travelling', 'Postage',
  'Subscription and Renewal Fees', 'Medical Exopenses', 'Foreign Travelling and Accomm', 'Legal Fees & Stamp Duty',
  'Other Expenses', 'Audit expenses', 'Consultancy Fees', 'Fuel -Electricity', 'Entertainment & Refreshment',
  'Labour Charges', 'Brokerage Fees', 'Advertisement - Recrruitment', 'Training &  Accommodation', 'Secratarial Charges'
];
const financeCharges = ['Bank Commission & Charges'];
const sellingAndDistribution = [
  'Sales Com~n, Target & Agent Inc', 'Advertisement & Sales Promotion', 'Packing Materials', 'Donation',
  'Vehicle License & Insurance', 'Vehicle Maintenance - Fuel', 'Vehicle Maintenance - Services', 'Sales Expenses',
  'Uniforms', 'Transport'
];
const financeCosts = ['Loan Interst - Accrude', 'Interest on Loans', 'Finance Cost - Non Operation'];
const genericBucketCodes = new Set(['REV', 'COS', 'OPEX', 'OINC', 'OEXP']);
const normalize = (value) => String(value ?? '').replace(/[^A-Za-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const centsOf = (value) => {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value ?? '0').trim());
  if (!match) return 0n;
  const magnitude = BigInt(match[2]) * 100n + BigInt(((match[3] || '') + '00').slice(0, 2));
  return match[1] ? -magnitude : magnitude;
};
const money = (cents) => {
  const sign = cents < 0n ? '-' : '';
  const absolute = cents < 0n ? -cents : cents;
  return `${sign}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
};
const percent = (numerator, denominator) => {
  if (denominator === 0n) return '0.00';
  const sign = (numerator < 0n) !== (denominator < 0n) ? '-' : '';
  const top = numerator < 0n ? -numerator : numerator;
  const bottom = denominator < 0n ? -denominator : denominator;
  const hundredths = (top * 10000n + bottom / 2n) / bottom;
  return `${sign}${hundredths / 100n}.${String(hundredths % 100n).padStart(2, '0')}`;
};

export function buildPnlRows(categories = [], groupTotals = {}) {
  const byName = new Map();
  for (const category of categories) {
    if (genericBucketCodes.has(String(category.code || '').toUpperCase())) continue;
    const key = normalize(category.name);
    const current = byName.get(key) || { amount: 0n, ids: [] };
    current.amount += centsOf(category.amount);
    if (category.id) current.ids.push(String(category.id));
    byName.set(key, current);
  }
  const used = new Set();
  const direct = (label) => {
    const key = normalize(label);
    const match = byName.get(key) || { amount: 0n, ids: [] };
    used.add(key);
    return match;
  };
  const section = (key, label) => ({ key, label, kind: 'section' });
  const amountRow = (key, label, value, ids = []) => ({ key, label, kind: 'amount', amount: money(value), categoryIds: ids });
  const totalRow = (key, label, value) => ({ key, label, kind: 'total', amount: money(value) });
  const percentageRow = (key, label, value) => ({ key, label, kind: 'percentage', amount: value });
  const sumRows = (labels) => labels.reduce((total, label) => total + direct(label).amount, 0n);

  const sales = direct('SALES @ MRP');
  const discount = direct('DISCOUNT');
  const actualSales = sales.amount - discount.amount;
  const vat = direct('VAT');
  const netOfVat = actualSales - vat.amount;
  const sscl = direct('SSCL');
  const netIncome = netOfVat - sscl.amount;
  const cog = direct('COG');
  const grossProfit = netIncome - cog.amount;
  const expenseTotal = centsOf(groupTotals.operating_expense);
  const operatingProfit = grossProfit - expenseTotal;
  const financeCost = sumRows(financeCosts);
  const profitAfterFinance = operatingProfit - financeCost;

  const rows = [
    amountRow('sales-mrp', 'SALES @ MRP', sales.amount, sales.ids),
    amountRow('discount', 'DISCOUNT', discount.amount, discount.ids),
    totalRow('actual-sales', 'ACTUAL SALES', actualSales),
    percentageRow('discount-percent', 'DIS %', percent(discount.amount, sales.amount)),
    amountRow('vat', 'VAT', vat.amount, vat.ids),
    totalRow('net-of-vat', 'NET OF VAT', netOfVat),
    amountRow('sscl', 'SSCL', sscl.amount, sscl.ids),
    totalRow('net-income', 'NET INCOME', netIncome),
    amountRow('cog', 'COG', cog.amount, cog.ids),
    totalRow('gross-profit', 'GP', grossProfit),
    percentageRow('gross-profit-percent', 'GP %', percent(grossProfit, netIncome)),
    totalRow('total-expenses', 'TOTAL EXPENSES', expenseTotal),
    totalRow('operating-profit', 'PROFIT/(LOSS)- Operation', operatingProfit),
    percentageRow('operating-profit-percent', 'NP % - Operation', percent(operatingProfit, netIncome)),
    amountRow('loan-interest-summary', 'Loan Interst - Accrude', direct('Loan Interst - Accrude').amount, direct('Loan Interst - Accrude').ids),
    totalRow('profit-after-finance', 'PROFIT/(LOSS) - After Finance Cost', profitAfterFinance),
    percentageRow('profit-after-finance-percent', 'NP % - After Finance Cost', percent(profitAfterFinance, netIncome)),
    section('administration-expenses', 'ADMINISTRATION EXPENSES')
  ];

  let adminTotal = 0n;
  for (const label of administration) {
    const item = direct(label); adminTotal += item.amount; rows.push(amountRow(`admin-${rows.length}`, label, item.amount, item.ids));
  }
  rows.push(totalRow('total-administration', 'Total ADMINISTRATION EXPENSES', adminTotal));

  rows.push(section('finance-charges', 'FINANCE CHARGES'));
  let financeChargesTotal = 0n;
  for (const label of financeCharges) {
    const item = direct(label); financeChargesTotal += item.amount; rows.push(amountRow(`finance-charge-${rows.length}`, label, item.amount, item.ids));
  }
  rows.push(totalRow('total-finance-charges', 'Total FINANCE CHARGES', financeChargesTotal));

  rows.push(section('selling-distribution', 'SELLING AND DISTRIBUTIN EXPENSES'));
  let sellingTotal = 0n;
  for (const label of sellingAndDistribution) {
    const item = direct(label); sellingTotal += item.amount; rows.push(amountRow(`selling-${rows.length}`, label, item.amount, item.ids));
  }
  rows.push(totalRow('total-selling-distribution', 'Total SELLING AND DISTRIBUTIN EXPENSE', sellingTotal));
  rows.push(totalRow('total-expense-detail', 'Total Expense', expenseTotal));
  const shared = direct('Shared Expenses');
  rows.push(amountRow('shared-expenses', 'Shared Expenses', shared.amount, shared.ids));
  for (const label of financeCosts) {
    const item = direct(label);
    rows.push(amountRow(`finance-cost-${normalize(label)}`, label, item.amount, item.ids));
  }

  const otherCategories = categories.filter((category) => genericBucketCodes.has(String(category.code || '').toUpperCase()) || !used.has(normalize(category.name)));
  if (otherCategories.length) {
    rows.push(section('other-categories', 'OTHER CATEGORIES'));
    for (const category of otherCategories) rows.push(amountRow(`other-${String(category.id || normalize(category.name))}`, category.name, centsOf(category.amount), category.id ? [String(category.id)] : []));
  }
  return rows;
}
