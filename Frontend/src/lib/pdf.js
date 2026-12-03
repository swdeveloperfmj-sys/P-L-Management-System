const pageWidth = 595;
const pageHeight = 842;
const margin = 40;

function printable(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '?');
}

function escaped(value) {
  return printable(value).replace(/([\\()])/g, '\\$1');
}

function wrap(value, limit = 76) {
  const words = printable(value).split(/\s+/).filter(Boolean);
  const result = [];
  let line = '';
  for (const word of words) {
    const pieces = word.match(new RegExp(`.{1,${limit}}`, 'g')) || [''];
    for (const piece of pieces) {
      if (line && `${line} ${piece}`.length > limit) {
        result.push(line);
        line = piece;
      } else line = line ? `${line} ${piece}` : piece;
    }
  }
  if (line) result.push(line);
  return result;
}

function amountText(value) {
  const raw = String(value ?? '0.00');
  const [whole = '0', fraction = ''] = raw.split('.');
  const negative = whole.startsWith('-');
  const digits = whole.replace('-', '') || '0';
  return `${negative ? '-' : ''}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${(fraction + '00').slice(0, 2)}`;
}

function scopeLinesFor({ companies, financialYear, month, consolidated, subCompany }) {
  const companyNames = companies.map((company) => company.name).join(', ');
  const heading = consolidated ? `Companies (${companies.length}): ${companyNames}` : `Company: ${companyNames || 'Company'}`;
  let lines = wrap(heading);
  if (consolidated && lines.length > 8) lines = [...lines.slice(0, 7), `... and ${companies.length} companies selected`];
  if (subCompany) lines.push(...wrap(`Sub-company: ${subCompany}`));
  lines.push(`Financial year: ${financialYear || 'All years'}    Month: ${month || 'All months'}`);
  return lines;
}

function paginate(rows, firstPageTop) {
  const pages = [];
  let remaining = [...rows];
  while (remaining.length) {
    const tableTop = pages.length === 0 ? firstPageTop : 780;
    let available = tableTop - 50 - 27;
    const pageRows = [];
    while (remaining.length) {
      const height = remaining[0].kind === 'section' ? 20 : 25;
      if (height > available && pageRows.length) break;
      pageRows.push(remaining.shift());
      available -= height;
      if (available <= 0) break;
    }
    pages.push({ rows: pageRows, tableTop });
  }
  if (!pages.length) pages.push({ rows: [], tableTop: firstPageTop });
  return pages;
}

function renderPage({ page, pageIndex, pageCount, rows, companies, financialYear, month, currency, consolidated, subCompany }) {
  const commands = [];
  const fillRect = (x, y, width, height, color) => commands.push(`${color} rg ${x} ${y} ${width} ${height} re f`);
  const drawLine = (x1, y1, x2, y2, color = '0.86 0.89 0.93', width = 0.6) => commands.push(`${color} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  const drawText = (value, x, y, size = 9, bold = false, color = '0.12 0.16 0.22') => {
    commands.push(`${color} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${escaped(value)}) Tj ET`);
  };
  const rightText = (value, right, y, size = 9, bold = false, color = '0.12 0.16 0.22') => {
    const text = printable(value);
    const approximateWidth = text.length * size * (bold ? 0.56 : 0.52);
    drawText(text, right - approximateWidth, y, size, bold, color);
  };

  let tableTop;
  if (pageIndex === 0) {
    drawText('Profit and Loss', margin, 795, 21, true, '0.07 0.15 0.28');
    drawText(consolidated ? 'Consolidated company report' : 'Company financial report', margin, 775, 10, false, '0.35 0.40 0.48');
    const scopeLines = scopeLinesFor({ companies, financialYear, month, consolidated, subCompany });
    let y = 755;
    for (const line of scopeLines) {
      drawText(line, margin, y, 8, false, '0.30 0.35 0.42');
      y -= 11;
    }
    tableTop = Math.min(735, y - 7);
  } else {
    drawText('Profit and Loss - continued', margin, 797, 16, true, '0.07 0.15 0.28');
    drawText(`${financialYear || 'All years'}  |  ${month || 'All months'}`, margin, 778, 9, false, '0.35 0.40 0.48');
    tableTop = page.tableTop;
  }

  const tableWidth = pageWidth - margin * 2;
  const headerHeight = 27;
  fillRect(margin, tableTop - headerHeight, tableWidth, headerHeight, '0.08 0.22 0.42');
  drawText('Description', margin + 9, tableTop - 17, 8, true, '1 1 1');
  rightText(`Predicted (${currency})`, 420, tableTop - 17, 8, true, '1 1 1');
  rightText(`Actual (${currency})`, pageWidth - margin - 9, tableTop - 17, 8, true, '1 1 1');

  let rowBottom = tableTop - headerHeight;
  let stripeIndex = 0;
  for (const row of page.rows) {
    const section = row.kind === 'section';
    const height = section ? 20 : 25;
    const bottom = rowBottom - height;
    const emphasized = row.kind === 'total' || ['net-income', 'gross-profit', 'operating-profit', 'profit-after-finance'].includes(row.key);
    if (section) fillRect(margin, bottom, tableWidth, height, '0.95 0.96 0.98');
    else if (row.key === 'net-income' || row.key === 'profit-after-finance') fillRect(margin, bottom, tableWidth, height, '0.91 0.95 1.00');
    else if (stripeIndex % 2 === 1) fillRect(margin, bottom, tableWidth, height, '0.98 0.985 0.99');
    drawLine(margin, bottom, pageWidth - margin, bottom);
    const textY = rowBottom - (section ? 13 : 16);
    drawText(row.label, margin + (section ? 8 : 9), textY, section ? 7.5 : 8.5, section || emphasized, section ? '0.35 0.40 0.48' : '0.12 0.16 0.22');
    if (!section) {
      const accrual = row.kind === 'percentage' ? `${row.accrual}%` : amountText(row.accrual);
      const actual = row.kind === 'percentage' ? `${row.actual}%` : amountText(row.actual);
      rightText(accrual, 420, textY, 8.5, emphasized, Number(row.accrual) < 0 ? '0.72 0.18 0.25' : '0.12 0.16 0.22');
      rightText(actual, pageWidth - margin - 9, textY, 8.5, emphasized, Number(row.actual) < 0 ? '0.72 0.18 0.25' : '0.12 0.16 0.22');
      stripeIndex += 1;
    }
    rowBottom = bottom;
  }

  drawText(`Amounts in ${currency}.`, margin, 32, 7.5, false, '0.40 0.44 0.50');
  rightText(`Page ${pageIndex + 1} of ${pageCount}`, pageWidth - margin, 32, 7.5, false, '0.40 0.44 0.50');
  return `${commands.join('\n')}\n`;
}

function buildPdf(options) {
  const { rows, companies, financialYear, month, currency, consolidated = true, subCompany } = options;
  const scopeLineCount = scopeLinesFor({ companies, financialYear, month, consolidated, subCompany }).length;
  const firstPageTop = Math.min(735, 755 - scopeLineCount * 11 - 7);
  const pages = paginate(rows, firstPageTop);
  const streams = pages.map((page, pageIndex) => renderPage({
    page,
    pageIndex,
    pageCount: pages.length,
    rows: page.rows,
    companies,
    financialYear,
    month,
    currency,
    consolidated,
    subCompany
  }));

  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', ''];
  const pageIds = [];
  const pageObjects = [];
  const encoder = new TextEncoder();
  streams.forEach((stream) => {
    const pageId = objects.length + 1;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    pageObjects.push({ pageId, contentId });
    objects.push('');
    objects.push(`<< /Length ${encoder.encode(stream).length} >>\nstream\n${stream}endstream`);
  });
  const regularFontId = objects.length + 1;
  const boldFontId = regularFontId + 1;
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  for (const { pageId, contentId } of pageObjects) {
    objects[pageId - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`;
  }
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(encoder.encode(pdf).length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([encoder.encode(pdf)], { type: 'application/pdf' });
}

export function downloadProfitAndLossPdf(options) {
  const blob = buildPdf(options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = options.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
