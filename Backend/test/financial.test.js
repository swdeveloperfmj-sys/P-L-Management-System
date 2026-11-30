import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/routes/financial.js';
import AccrualEntry from '../src/models/AccrualEntry.js';
import ActualEntry from '../src/models/ActualEntry.js';
import app from '../src/app.js';
import XLSX from 'xlsx';

test('calculates statement totals with exact cents', () => {
  const result = calculate({ revenue: '100.10', cost_of_sales: '25.04', operating_expense: '15.01', other_income: '3.02', other_expense: '2.00' });
  assert.equal(result.grossProfit, '75.06');
  assert.equal(result.operatingProfit, '60.05');
  assert.equal(result.netProfit, '61.07');
  assert.equal(result.totalExpenses, '42.05');
});

test('keeps negative results exact', () => {
  const result = calculate({ revenue: '0.10', cost_of_sales: '1.25', operating_expense: '0.00', other_income: '0.00', other_expense: '0.00' });
  assert.equal(result.grossProfit, '-1.15');
  assert.equal(result.netProfit, '-1.15');
});

test('stores accrual and actual entries in separate collections', () => {
  assert.equal(AccrualEntry.collection.name, 'accrualentries');
  assert.equal(ActualEntry.collection.name, 'actualentries');
  assert.notEqual(AccrualEntry.collection.name, ActualEntry.collection.name);
});

test('reads both legacy XLS and modern XLSX workbooks', () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Company Code', 'Amount'], ['ACME', '125.40']]), 'Companies');
  for (const bookType of ['xls', 'xlsx']) {
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType });
    const parsed = XLSX.read(buffer, { type: 'buffer' });
    assert.deepEqual(parsed.SheetNames, ['Companies']);
    assert.deepEqual(XLSX.utils.sheet_to_json(parsed.Sheets.Companies), [{ 'Company Code': 'ACME', Amount: '125.40' }]);
  }
});

test('health endpoint responds through the API app', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.success, true);
    assert.equal(result.data.status, 'ok');
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test('P&L endpoint validates its mode before querying the database', async () => {
  const server = app.listen(0);
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/pnl?mode=unknown`);
    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /Mode must be/);
  } finally { await new Promise((resolve) => server.close(resolve)); }
});

test('Excel import preview accepts both supported file extensions', async () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Company Code', 'Company Name'], ['ACME', 'Example Company']]), 'Companies');
  const server = app.listen(0);
  try {
    const { port } = server.address();
    for (const bookType of ['xls', 'xlsx']) {
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType });
      const form = new FormData();
      form.append('file', new Blob([buffer]), `companies.${bookType}`);
      const response = await fetch(`http://127.0.0.1:${port}/api/import/preview`, { method: 'POST', body: form });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.data.selectedSheet, 'Companies');
      assert.deepEqual(body.data.headers, ['Company Code', 'Company Name']);
    }
  } finally { await new Promise((resolve) => server.close(resolve)); }
});
