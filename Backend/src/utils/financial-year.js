import { fail } from './api.js';

const yearPattern = /^(?:\d{4}|\d{4}[-/]\d{2,4})$/;

export function financialYearMatch(query) {
  const exact = query.financialYear ? String(query.financialYear) : '';
  const from = query.financialYearFrom ? String(query.financialYearFrom) : exact;
  const to = query.financialYearTo ? String(query.financialYearTo) : exact;

  if (exact && (query.financialYearFrom || query.financialYearTo)) {
    throw fail(400, 'Choose either one financial year or a from/to year range.');
  }
  for (const year of [from, to].filter(Boolean)) {
    if (!yearPattern.test(year)) throw fail(400, 'Financial year format must be YYYY or YYYY-YY.');
  }
  if (from && to && from > to) throw fail(400, 'From financial year must be before or equal to To financial year.');
  if (!from && !to) return null;
  if (exact) return { financialYear: exact };

  const range = {};
  if (from) range.$gte = from;
  if (to) range.$lte = to;
  return { financialYear: range };
}

export function financialYearLabel(query) {
  const exact = query.financialYear ? String(query.financialYear) : '';
  if (exact) return exact;
  const from = query.financialYearFrom ? String(query.financialYearFrom) : '';
  const to = query.financialYearTo ? String(query.financialYearTo) : '';
  if (from && to) return from === to ? from : `${from} to ${to}`;
  if (from) return `${from} onward`;
  if (to) return `Through ${to}`;
  return 'All financial years';
}
