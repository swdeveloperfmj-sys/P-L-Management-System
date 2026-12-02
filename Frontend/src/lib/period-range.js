export function periodFromDate(dateValue) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(dateValue || ''));
  if (!match) return null;
  return { financialYear: match[1], month: String(Number(match[2])) };
}

export function periodRangeParams(fromDate, toDate) {
  const from = periodFromDate(fromDate);
  const to = periodFromDate(toDate);
  return {
    ...(from ? { periodFromYear: from.financialYear, periodFromMonth: from.month } : {}),
    ...(to ? { periodToYear: to.financialYear, periodToMonth: to.month } : {})
  };
}

export function sameMonth(fromDate, toDate) {
  const from = periodFromDate(fromDate);
  const to = periodFromDate(toDate);
  return Boolean(from && to && from.financialYear === to.financialYear && from.month === to.month);
}

export function monthStartDate(year, month) {
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

export function monthEndDate(year, month) {
  const end = new Date(Number(year), Number(month), 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(end).padStart(2, '0')}`;
}
