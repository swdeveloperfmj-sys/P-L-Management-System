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

export function financialMonthMatch(query) {
  const exact = query.month ? String(query.month) : '';
  const from = query.monthFrom ? String(query.monthFrom) : '';
  const to = query.monthTo ? String(query.monthTo) : '';
  if (exact && (from || to)) throw fail(400, 'Choose either one month or a from/to month range.');

  const parsed = [exact, from, to].filter(Boolean).map((month) => {
    const value = Number(month);
    if (!Number.isInteger(value) || value < 1 || value > 12) throw fail(400, 'Month must be between 1 and 12.');
    return value;
  });
  if (!parsed.length) return null;
  if (exact) return { month: parsed[0] };

  const [fromMonth, toMonth] = [from ? Number(from) : null, to ? Number(to) : null];
  if (fromMonth && toMonth) {
    if (fromMonth <= toMonth) return { month: { $gte: fromMonth, $lte: toMonth } };
    return { $or: [{ month: { $gte: fromMonth } }, { month: { $lte: toMonth } }] };
  }
  if (fromMonth) return { month: { $gte: fromMonth } };
  return { month: { $lte: toMonth } };
}

export function financialPeriodMatch(query) {
  const fromYear = query.periodFromYear ? String(query.periodFromYear) : '';
  const fromMonth = query.periodFromMonth ? String(query.periodFromMonth) : '';
  const toYear = query.periodToYear ? String(query.periodToYear) : '';
  const toMonth = query.periodToMonth ? String(query.periodToMonth) : '';
  const hasFrom = Boolean(fromYear || fromMonth);
  const hasTo = Boolean(toYear || toMonth);
  if (!hasFrom && !hasTo) return null;
  if (query.financialYear || query.financialYearFrom || query.financialYearTo || query.month || query.monthFrom || query.monthTo) {
    throw fail(400, 'Choose either reporting period dates or separate year and month filters.');
  }
  if ((hasFrom && (!fromYear || !fromMonth)) || (hasTo && (!toYear || !toMonth))) {
    throw fail(400, 'Choose both the financial year and month for each reporting period.');
  }
  for (const year of [fromYear, toYear].filter(Boolean)) {
    if (!yearPattern.test(year)) throw fail(400, 'Financial year format must be YYYY or YYYY-YY.');
  }
  const parseMonth = (month) => {
    const value = Number(month);
    if (!Number.isInteger(value) || value < 1 || value > 12) throw fail(400, 'Month must be between 1 and 12.');
    return value;
  };
  const fromMonthNumber = hasFrom ? parseMonth(fromMonth) : null;
  const toMonthNumber = hasTo ? parseMonth(toMonth) : null;
  if (hasFrom && hasTo) {
    const yearOrder = fromYear.localeCompare(toYear, undefined, { numeric: true });
    if (yearOrder > 0 || (yearOrder === 0 && fromMonthNumber > toMonthNumber)) {
      throw fail(400, 'From reporting period must be before or equal to To reporting period.');
    }
    if (yearOrder === 0) return { financialYear: fromYear, month: { $gte: fromMonthNumber, $lte: toMonthNumber } };
    return { $or: [
      { financialYear: fromYear, month: { $gte: fromMonthNumber } },
      { financialYear: { $gt: fromYear, $lt: toYear } },
      { financialYear: toYear, month: { $lte: toMonthNumber } }
    ] };
  }
  if (hasFrom) return { $or: [
    { financialYear: { $gt: fromYear } },
    { financialYear: fromYear, month: { $gte: fromMonthNumber } }
  ] };
  return { $or: [
    { financialYear: { $lt: toYear } },
    { financialYear: toYear, month: { $lte: toMonthNumber } }
  ] };
}

export function financialYearLabel(query) {
  const exact = query.financialYear ? String(query.financialYear) : '';
  if (exact) return exact;
  const periodFrom = query.periodFromYear ? String(query.periodFromYear) : '';
  const periodTo = query.periodToYear ? String(query.periodToYear) : '';
  if (periodFrom && periodTo) return periodFrom === periodTo ? periodFrom : `${periodFrom} to ${periodTo}`;
  if (periodFrom) return `${periodFrom} onward`;
  if (periodTo) return `Through ${periodTo}`;
  const from = query.financialYearFrom ? String(query.financialYearFrom) : '';
  const to = query.financialYearTo ? String(query.financialYearTo) : '';
  if (from && to) return from === to ? from : `${from} to ${to}`;
  if (from) return `${from} onward`;
  if (to) return `Through ${to}`;
  return 'All financial years';
}
