import ExcelJS from 'exceljs';
import { getCachedSchoolProfile, getPrintSignPrefs, PrintSignatureOptions } from './schoolProfile';
import { formatDateDDMMYYYY, getDayName } from './dateUtils';

const INK = 'FF141414';
const PAPER_BG = 'FFFCFBF7';
const BANNER_BG = 'FFEAE9E4';
const THEAD_BG = 'FFF2F1ED';
const FOOTER_BG = 'FFFAF9F5';
const WHITE_BG = 'FFFFFFFF';
const OPENING_BG = 'FFF9F9F8';
const GREEN_FG = 'FF15803D';
const GREEN_BG = 'FFF0FDF4';
const RED_FG = 'FFB91C1C';
const RED_BG = 'FFFEF2F2';
const BLUE_FG = 'FF1D4ED8';
const BLUE_BG = 'FFEFF6FF';
const GRAY_FG = 'FF6B7280';
const MUTED_FG = 'FF555555';
const NEUTRAL_BADGE_BG = 'FFF3F4F6';
const NEUTRAL_BADGE_FG = 'FF374151';
const AMBER_FG = 'FFB45309';
const AMBER_BG = 'FFFFFBEB';
const MATCH_BG = 'FFDCFCE7';
const MATCH_FG = 'FF166534';
const WARN_BG = 'FFFEF3C7';
const WARN_FG = 'FF92400E';
const GRID_LINE = 'FFD4D3CE';
const DASH_LINE = 'FF9CA3AF';

function getEffectiveSchoolAndSigns(schoolNameOverride?: string): {
  schoolName: string;
  signs: PrintSignatureOptions;
} {
  const profile = getCachedSchoolProfile();
  const prefs = getPrintSignPrefs();
  const resolvedName =
    schoolNameOverride &&
    schoolNameOverride !== 'SmartSchool Accounts Manager' &&
    schoolNameOverride !== 'School Accounts Register'
      ? schoolNameOverride
      : profile.name || 'SHRI GURU TEG BAHADUR PLATINUM SCHOOL';
  return {
    schoolName: resolvedName,
    signs: {
      includePreparedBy: prefs.includePreparedBy === true,
      includeAccountant: prefs.includeAccountant === true,
      includePrincipal: prefs.includePrincipal,
      includeManager: prefs.includeManager,
      preparedByName: prefs.preparedByName !== undefined ? prefs.preparedByName : '',
      accountantName: prefs.accountantName !== undefined ? prefs.accountantName : profile.accountant_name || '',
      principalName: prefs.principalName !== undefined ? prefs.principalName : profile.principal_name || '',
      managerName: prefs.managerName !== undefined ? prefs.managerName : profile.manager_name || '',
      includeDevCredit: prefs.includeDevCredit === true,
    },
  };
}

function formatDateShort(dateStr?: string): string {
  if (!dateStr) return '-';
  return formatDateDDMMYYYY(dateStr);
}

function formatDateNumeric(dateStr?: string): string {
  if (!dateStr) return '-';
  return formatDateDDMMYYYY(dateStr);
}

function estimateRowHeight(texts: (string | undefined)[], colCharWidth = 34, base = 22): number {
  let totalLines = 1;
  for (const t of texts) {
    if (!t) continue;
    const rawLines = String(t).split('\n');
    let wrapped = 0;
    for (const ln of rawLines) {
      wrapped += Math.max(1, Math.ceil(ln.length / colCharWidth));
    }
    totalLines = Math.max(totalLines, wrapped);
  }
  return Math.max(base, totalLines * 14 + 8);
}

function solidFill(argb: string): ExcelJS.Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

function styleRangeRow(
  ws: ExcelJS.Worksheet,
  rowNum: number,
  cStart: number,
  cEnd: number,
  opts: {
    fillArgb?: string;
    top?: ExcelJS.Border;
    bottom?: ExcelJS.Border;
    left?: ExcelJS.Border;
    right?: ExcelJS.Border;
    innerVertical?: ExcelJS.Border;
  }
) {
  for (let c = cStart; c <= cEnd; c++) {
    const cell = ws.getCell(rowNum, c);
    if (opts.fillArgb) cell.fill = solidFill(opts.fillArgb);
    const b: Partial<ExcelJS.Borders> = { ...(cell.border || {}) };
    if (opts.top) b.top = opts.top;
    if (opts.bottom) b.bottom = opts.bottom;
    if (c === cStart && opts.left) b.left = opts.left;
    else if (c > cStart && opts.innerVertical) b.left = opts.innerVertical;
    if (c === cEnd && opts.right) b.right = opts.right;
    else if (c < cEnd && opts.innerVertical) b.right = opts.innerVertical;
    cell.border = b;
  }
}

function createRegisterWorksheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  colWidths: number[]
): ExcelJS.Worksheet {
  const safeName = sheetName.substring(0, 31).replace(/[\\/*?:[\]]/g, '') || 'Register';
  const ws = wb.addWorksheet(safeName, {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.25,
        right: 0.25,
        top: 0.35,
        bottom: 0.35,
        header: 0.15,
        footer: 0.15,
      },
    },
  });
  ws.columns = colWidths.map(width => ({ width }));
  return ws;
}

function appendExcelSignatureAndFooter(
  ws: ExcelJS.Worksheet,
  startRow: number,
  totalCols: number,
  schoolName: string,
  signs: PrintSignatureOptions,
  reportDate?: string
) {
  let r = startRow;
  const mediumFrame: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const dottedTop: ExcelJS.Border = { style: 'dotted', color: { argb: DASH_LINE } };

  const sigItems: string[] = [];
  if (signs.includePreparedBy) {
    sigItems.push(`__________________________\nPREPARED BY${signs.preparedByName ? `\n(${signs.preparedByName.trim()})` : ''}`);
  }
  if (signs.includeAccountant) {
    sigItems.push(`__________________________\nACCOUNTANT SIGNATURE${signs.accountantName ? `\n(${signs.accountantName.trim()})` : ''}`);
  }
  if (signs.includePrincipal) {
    sigItems.push(`__________________________\nPRINCIPAL SIGNATURE${signs.principalName ? `\n(${signs.principalName.trim()})` : ''}`);
  }
  if (signs.includeManager) {
    sigItems.push(`__________________________\nMANAGER SIGNATURE${signs.managerName ? `\n(${signs.managerName.trim()})` : ''}`);
  }

  if (sigItems.length > 0) {
    const row = ws.getRow(r);
    row.height = 58;

    const count = sigItems.length;
    if (count === 1) {
      const startCol = Math.max(totalCols - Math.max(Math.floor(totalCols / 2), 1) + 1, 1);
      if (startCol > 1) ws.mergeCells(r, 1, r, startCol - 1);
      if (totalCols > startCol) ws.mergeCells(r, startCol, r, totalCols);
      const cell = ws.getCell(r, startCol);
      cell.value = sigItems[0];
      cell.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: INK } };
      cell.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
    } else {
      const step = Math.max(1, Math.floor(totalCols / count));
      let curCol = 1;
      sigItems.forEach((txt, idx) => {
        const endCol = idx === count - 1 ? totalCols : Math.min(totalCols, curCol + step - 1);
        if (endCol > curCol) ws.mergeCells(r, curCol, r, endCol);
        const cell = ws.getCell(r, curCol);
        cell.value = txt;
        cell.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: INK } };
        cell.alignment = { horizontal: 'center', vertical: 'bottom', wrapText: true };
        curCol = endCol + 1;
      });
    }

    styleRangeRow(ws, r, 1, totalCols, {
      fillArgb: WHITE_BG,
      top: dottedTop,
      left: mediumFrame,
      right: mediumFrame,
    });
    r++;
  }

  const dateObj = reportDate || new Date();
  const dateBadge = `DATE: ${formatDateDDMMYYYY(dateObj)} (${getDayName(dateObj).toUpperCase()})`;

  // Verified Official Register & Developer Credit Footer
  const footerRow = ws.getRow(r);
  footerRow.height = 24;
  const leftEnd = Math.max(Math.floor(totalCols / 2), 1);
  if (totalCols > 1) {
    if (leftEnd > 1) ws.mergeCells(r, 1, r, leftEnd);
    if (totalCols > leftEnd + 1) ws.mergeCells(r, leftEnd + 1, r, totalCols);

    const fLeft = ws.getCell(r, 1);
    fLeft.value = `VERIFIED OFFICIAL REGISTER • ${schoolName.toUpperCase()} • ${dateBadge}`;
    fLeft.font = { name: 'Consolas', size: 8.5, color: { argb: GRAY_FG } };
    fLeft.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

    const fRight = ws.getCell(r, leftEnd + 1);
    if (signs.includeDevCredit) {
      fRight.value = {
        richText: [
          { text: 'DESIGNED AND DEVELOPED BY : ', font: { name: 'Segoe UI', size: 8, color: { argb: GRAY_FG } } },
          { text: 'Mr. Dalwinder Singh', font: { name: 'Georgia', size: 10, bold: true, color: { argb: INK } } },
        ],
      };
    } else {
      fRight.value = '';
    }
    fRight.alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };
  } else {
    const fOnly = ws.getCell(r, 1);
    fOnly.value = signs.includeDevCredit
      ? `VERIFIED OFFICIAL REGISTER • ${schoolName.toUpperCase()} • ${dateBadge} | Designed and Developed by : Mr. Dalwinder Singh`
      : `VERIFIED OFFICIAL REGISTER • ${schoolName.toUpperCase()} • ${dateBadge}`;
    fOnly.font = { name: 'Segoe UI', size: 8.5, color: { argb: GRAY_FG } };
    fOnly.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  styleRangeRow(ws, r, 1, totalCols, {
    fillArgb: FOOTER_BG,
    top: mediumFrame,
    bottom: mediumFrame,
    left: mediumFrame,
    right: mediumFrame,
  });
}

async function triggerExcelDownload(wb: ExcelJS.Workbook, fileName: string) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Trigger download of UTF-8 CSV file (with BOM for perfect Excel compatibility)
 */
export function downloadCsvFile(rows: (string | number | null | undefined)[][], fileName: string) {
  const csvContent = rows
    .map(row =>
      row
        .map(cell => {
          if (cell === null || cell === undefined) return '""';
          const str = String(cell).replace(/"/g, '""');
          return `"${str}"`;
        })
        .join(',')
    )
    .join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getTypeStyle(typeVal: string): { bg: string; fg: string } {
  const t = String(typeVal || '').toUpperCase();
  if (t.includes('RECEIPT')) return { bg: GREEN_BG, fg: GREEN_FG };
  if (t.includes('PAYMENT')) return { bg: RED_BG, fg: RED_FG };
  if (t.includes('CONTRA')) return { bg: BLUE_BG, fg: BLUE_FG };
  return { bg: NEUTRAL_BADGE_BG, fg: NEUTRAL_BADGE_FG };
}

// -------------------------------------------------------------
// Specialized Exporters Matching Print Preview 1:1
// -------------------------------------------------------------

/**
 * DAY BOOK — Exact 1:1 Print Preview Visual Clone
 */
export function exportDayBook(
  monthLabel: string,
  receipts: any[],
  payments: any[],
  summary: { totalReceipts: number; totalPayments: number; netBalance: number; openingBalance?: number; closingBalance?: number },
  format: 'excel' | 'csv' = 'excel',
  schoolNameArg?: string
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const filename = `DayBook_${monthLabel.replace(/[^a-zA-Z0-9-]/g, '_')}`;

  if (format === 'csv') {
    const csvRows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      [`DAY BOOK - ${monthLabel.toUpperCase()}`],
      ['RECEIPTS (DEBIT SIDE)', '', '', '', '', '|', 'PAYMENTS (CREDIT SIDE)', '', '', '', ''],
      ['Date', 'Vch No.', 'Type', 'Particular', 'Amount (₹)', '|', 'Date', 'Vch No.', 'Type', 'Particular', 'Amount (₹)'],
    ];
    const maxRows = Math.max(receipts.length, payments.length, 1);
    for (let i = 0; i < maxRows; i++) {
      const r = receipts[i];
      const p = payments[i];
      const rPart = r && !r.isPlaceholder ? [r.particulars || r.account_name || '-', r.narration ? String(r.narration).trim() : ''].filter(Boolean).join('\n') : '';
      const pPart = p && !p.isPlaceholder ? [p.particulars || p.account_name || '-', p.narration ? String(p.narration).trim() : ''].filter(Boolean).join('\n') : '';
      csvRows.push([
        r && !r.isPlaceholder ? formatDateShort(r.date) : '',
        r && !r.isPlaceholder ? (r.voucher_no || '-') : '',
        r && !r.isPlaceholder ? (r.type || '-') : '',
        rPart,
        r && !r.isPlaceholder ? (Number(r.amount || 0) > 0 ? Number(r.amount) : '-') : '',
        '|',
        p && !p.isPlaceholder ? formatDateShort(p.date) : '',
        p && !p.isPlaceholder ? (p.voucher_no || '-') : '',
        p && !p.isPlaceholder ? (p.type || '-') : '',
        pPart,
        p && !p.isPlaceholder ? (Number(p.amount || 0) > 0 ? Number(p.amount) : '-') : '',
      ]);
    }
    csvRows.push(['TOTAL RECEIPTS:', '', '', '', Number(summary.totalReceipts || 0), '|', 'TOTAL PAYMENTS:', '', '', '', Number(summary.totalPayments || 0)]);
    downloadCsvFile(csvRows, filename);
    return;
  }

  const wb = new ExcelJS.Workbook();
  const ws = createRegisterWorksheet(wb, 'Day Book', [10, 12, 11, 34, 15, 10, 12, 11, 34, 15]);
  const totalCols = 10;
  const med: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: INK } };
  const grid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };
  const dbl: ExcelJS.Border = { style: 'double', color: { argb: INK } };

  // Row 1: School Name
  ws.mergeCells(1, 1, 1, totalCols);
  ws.getRow(1).height = 24;
  const r1 = ws.getCell(1, 1);
  r1.value = schoolName.toUpperCase();
  r1.font = { name: 'Georgia', size: 13, bold: true, color: { argb: INK } };
  r1.alignment = { horizontal: 'center', vertical: 'bottom' };
  styleRangeRow(ws, 1, 1, totalCols, { fillArgb: PAPER_BG, top: med, left: med, right: med });

  // Row 2: Title
  ws.mergeCells(2, 1, 2, totalCols);
  ws.getRow(2).height = 20;
  const r2 = ws.getCell(2, 1);
  r2.value = `DAY BOOK – ${monthLabel.toUpperCase()}`;
  r2.font = { name: 'Georgia', size: 10.5, bold: true, color: { argb: INK } };
  r2.alignment = { horizontal: 'center', vertical: 'top' };
  styleRangeRow(ws, 2, 1, totalCols, { fillArgb: PAPER_BG, bottom: thin, left: med, right: med });

  // Row 3: Dual Side Banners
  ws.mergeCells(3, 1, 3, 5);
  ws.mergeCells(3, 6, 3, 10);
  ws.getRow(3).height = 22;
  const bLeft = ws.getCell(3, 1);
  bLeft.value = 'RECEIPTS (DEBIT SIDE)';
  bLeft.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  bLeft.alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 3, 1, 5, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  const bRight = ws.getCell(3, 6);
  bRight.value = 'PAYMENTS (CREDIT SIDE)';
  bRight.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  bRight.alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 3, 6, 10, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  // Row 4: Table Column Headers
  ws.getRow(4).height = 20;
  const headers = ['DATE', 'VCH NO.', 'TYPE', 'PARTICULAR', 'AMOUNT (₹)', 'DATE', 'VCH NO.', 'TYPE', 'PARTICULAR', 'AMOUNT (₹)'];
  const headerAligns: ExcelJS.Alignment['horizontal'][] = ['center', 'center', 'center', 'left', 'right', 'center', 'center', 'center', 'left', 'right'];
  headers.forEach((h, idx) => {
    const cell = ws.getCell(4, idx + 1);
    cell.value = h;
    cell.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: MUTED_FG } };
    cell.alignment = { horizontal: headerAligns[idx], vertical: 'middle' };
  });
  styleRangeRow(ws, 4, 1, 5, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });
  styleRangeRow(ws, 4, 6, 10, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });

  // Rows 5+: Data
  let rowCursor = 5;
  const maxRows = Math.max(receipts.length, payments.length, 1);
  for (let i = 0; i < maxRows; i++) {
    const rec = receipts[i];
    const pay = payments[i];

    const rHas = rec && !rec.isPlaceholder;
    const pHas = pay && !pay.isPlaceholder;

    const rPart = rHas ? String(rec.particulars || rec.account_name || '-') : '';
    const rNarr = rHas && rec.narration ? String(rec.narration).trim() : '';
    const pPart = pHas ? String(pay.particulars || pay.account_name || '-') : '';
    const pNarr = pHas && pay.narration ? String(pay.narration).trim() : '';

    ws.getRow(rowCursor).height = estimateRowHeight([
      rNarr ? `${rPart}\n${rNarr}` : rPart,
      pNarr ? `${pPart}\n${pNarr}` : pPart,
    ], 32, 24);

    // Base row frame & grid
    styleRangeRow(ws, rowCursor, 1, 5, { fillArgb: PAPER_BG, bottom: grid, left: med, right: med, innerVertical: grid });
    styleRangeRow(ws, rowCursor, 6, 10, { fillArgb: PAPER_BG, bottom: grid, left: med, right: med, innerVertical: grid });

    if (rHas) {
      const c1 = ws.getCell(rowCursor, 1);
      c1.value = formatDateShort(rec.date);
      c1.font = { name: 'Segoe UI', size: 9, color: { argb: INK } };
      c1.alignment = { horizontal: 'center', vertical: 'middle' };

      const c2 = ws.getCell(rowCursor, 2);
      c2.value = rec.voucher_no || '-';
      c2.font = { name: 'Consolas', size: 9, bold: true, color: { argb: INK } };
      c2.alignment = { horizontal: 'center', vertical: 'middle' };

      const c3 = ws.getCell(rowCursor, 3);
      const tSt = getTypeStyle(rec.type);
      c3.value = String(rec.type || '-').toUpperCase();
      c3.font = { name: 'Segoe UI', size: 8, bold: true, color: { argb: tSt.fg } };
      c3.fill = solidFill(tSt.bg);
      c3.alignment = { horizontal: 'center', vertical: 'middle' };

      const c4 = ws.getCell(rowCursor, 4);
      c4.value = rNarr
        ? {
            richText: [
              { text: rPart, font: { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } } },
              { text: `\n${rNarr}`, font: { name: 'Segoe UI', size: 8.5, italic: true, color: { argb: GRAY_FG } } },
            ],
          }
        : rPart;
      if (!rNarr) c4.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
      c4.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      const c5 = ws.getCell(rowCursor, 5);
      const amt = Number(rec.amount || 0);
      c5.value = amt > 0 ? amt : '-';
      c5.numFmt = '#,##0.00';
      c5.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: GREEN_FG } };
      c5.alignment = { horizontal: 'right', vertical: 'middle' };
    }

    if (pHas) {
      const c6 = ws.getCell(rowCursor, 6);
      c6.value = formatDateShort(pay.date);
      c6.font = { name: 'Segoe UI', size: 9, color: { argb: INK } };
      c6.alignment = { horizontal: 'center', vertical: 'middle' };

      const c7 = ws.getCell(rowCursor, 7);
      c7.value = pay.voucher_no || '-';
      c7.font = { name: 'Consolas', size: 9, bold: true, color: { argb: INK } };
      c7.alignment = { horizontal: 'center', vertical: 'middle' };

      const c8 = ws.getCell(rowCursor, 8);
      const tSt = getTypeStyle(pay.type);
      c8.value = String(pay.type || '-').toUpperCase();
      c8.font = { name: 'Segoe UI', size: 8, bold: true, color: { argb: tSt.fg } };
      c8.fill = solidFill(tSt.bg);
      c8.alignment = { horizontal: 'center', vertical: 'middle' };

      const c9 = ws.getCell(rowCursor, 9);
      c9.value = pNarr
        ? {
            richText: [
              { text: pPart, font: { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } } },
              { text: `\n${pNarr}`, font: { name: 'Segoe UI', size: 8.5, italic: true, color: { argb: GRAY_FG } } },
            ],
          }
        : pPart;
      if (!pNarr) c9.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
      c9.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      const c10 = ws.getCell(rowCursor, 10);
      const amt = Number(pay.amount || 0);
      c10.value = amt > 0 ? amt : '-';
      c10.numFmt = '#,##0.00';
      c10.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: RED_FG } };
      c10.alignment = { horizontal: 'right', vertical: 'middle' };
    }

    rowCursor++;
  }

  // Totals Bar
  ws.getRow(rowCursor).height = 24;
  ws.mergeCells(rowCursor, 1, rowCursor, 4);
  ws.mergeCells(rowCursor, 6, rowCursor, 9);

  styleRangeRow(ws, rowCursor, 1, 5, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });
  styleRangeRow(ws, rowCursor, 6, 10, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  const tl = ws.getCell(rowCursor, 1);
  tl.value = 'TOTAL RECEIPTS:';
  tl.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  tl.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  const tvLeft = ws.getCell(rowCursor, 5);
  tvLeft.value = Number(summary.totalReceipts || 0);
  tvLeft.numFmt = '₹#,##0.00';
  tvLeft.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: GREEN_FG } };
  tvLeft.alignment = { horizontal: 'right', vertical: 'middle' };
  tvLeft.border = { ...(tvLeft.border || {}), bottom: dbl };

  const tr = ws.getCell(rowCursor, 6);
  tr.value = 'TOTAL PAYMENTS:';
  tr.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  tr.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  const tvRight = ws.getCell(rowCursor, 10);
  tvRight.value = Number(summary.totalPayments || 0);
  tvRight.numFmt = '₹#,##0.00';
  tvRight.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: RED_FG } };
  tvRight.alignment = { horizontal: 'right', vertical: 'middle' };
  tvRight.border = { ...(tvRight.border || {}), bottom: dbl };

  rowCursor++;
  appendExcelSignatureAndFooter(ws, rowCursor, totalCols, schoolName, signs);
  triggerExcelDownload(wb, filename).catch(err => console.error('Excel export error:', err));
}

/**
 * CASH BOOK (Daily Register & Monthly View) — Exact 1:1 Print Preview Visual Clone
 */
export function exportCashBook(
  periodHeading: string,
  receipts: any[],
  payments: any[],
  summary: { openingBalance: number; totalReceipts: number; totalPayments: number; closingBalance: number },
  format: 'excel' | 'csv' = 'excel',
  schoolNameArg?: string,
  accountName: string = 'Cash in Hand',
  periodSubTitle?: string
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const subtitle = periodSubTitle || `DATE: ${periodHeading}`;
  const filename = `CashBook_${periodHeading.replace(/[^a-zA-Z0-9-]/g, '_')}`;

  if (format === 'csv') {
    const csvRows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      [`CASH BOOK - ${accountName.toUpperCase()}`],
      [subtitle.toUpperCase()],
      ['RECEIPTS (DEBIT SIDE)', '', '', '', '|', 'PAYMENTS (CREDIT SIDE)', '', '', ''],
      ['Date', 'Vch No.', 'Particulars', 'Amount (₹)', '|', 'Date', 'Vch No.', 'Particulars', 'Amount (₹)'],
    ];
    const maxLen = Math.max(receipts.length, payments.length, 1);
    for (let i = 0; i < maxLen; i++) {
      const r = receipts[i];
      const p = payments[i];
      const rAmt = r && !r.isPlaceholder ? Number(r.amount ?? r.debit ?? 0) : 0;
      const pAmt = p && !p.isPlaceholder ? Number(p.amount ?? p.credit ?? 0) : 0;
      csvRows.push([
        r && !r.isPlaceholder ? (r.date ? formatDateNumeric(r.date) : '-') : '',
        r && !r.isPlaceholder ? (r.voucher_no || '-') : '',
        r && !r.isPlaceholder ? String(r.particulars || r.account_name || '-') : '',
        r && !r.isPlaceholder ? (rAmt > 0 ? rAmt : '-') : '',
        '|',
        p && !p.isPlaceholder ? (p.date ? formatDateNumeric(p.date) : '-') : '',
        p && !p.isPlaceholder ? (p.voucher_no || '-') : '',
        p && !p.isPlaceholder ? String(p.particulars || p.account_name || '-') : '',
        p && !p.isPlaceholder ? (pAmt > 0 ? pAmt : '-') : '',
      ]);
    }
    csvRows.push(['TOTAL RECEIPTS (Dr):', '', '', Number(summary.totalReceipts || 0), '|', 'TOTAL PAYMENTS (Cr):', '', '', Number(summary.totalPayments || 0)]);
    downloadCsvFile(csvRows, filename);
    return;
  }

  const wb = new ExcelJS.Workbook();
  const ws = createRegisterWorksheet(wb, 'Cash Book', [12, 12, 38, 16, 12, 12, 38, 16]);
  const totalCols = 8;
  const med: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: INK } };
  const grid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };
  const dbl: ExcelJS.Border = { style: 'double', color: { argb: INK } };

  // Header Box
  ws.mergeCells(1, 1, 1, totalCols);
  ws.getRow(1).height = 18;
  const r1 = ws.getCell(1, 1);
  r1.value = schoolName.toUpperCase();
  r1.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: MUTED_FG } };
  r1.alignment = { horizontal: 'center', vertical: 'bottom' };
  styleRangeRow(ws, 1, 1, totalCols, { fillArgb: PAPER_BG, top: med, left: med, right: med });

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getRow(2).height = 24;
  const r2 = ws.getCell(2, 1);
  r2.value = `CASH BOOK - ${accountName.toUpperCase()}`;
  r2.font = { name: 'Georgia', size: 14, bold: true, color: { argb: INK } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 2, 1, totalCols, { fillArgb: PAPER_BG, left: med, right: med });

  ws.mergeCells(3, 1, 3, totalCols);
  ws.getRow(3).height = 20;
  const r3 = ws.getCell(3, 1);
  r3.value = subtitle.toUpperCase();
  r3.font = { name: 'Consolas', size: 10, bold: true, color: { argb: INK } };
  r3.alignment = { horizontal: 'center', vertical: 'top' };
  styleRangeRow(ws, 3, 1, totalCols, { fillArgb: PAPER_BG, bottom: thin, left: med, right: med });

  // Dual Banners
  ws.mergeCells(4, 1, 4, 4);
  ws.mergeCells(4, 5, 4, 8);
  ws.getRow(4).height = 22;
  const bL = ws.getCell(4, 1);
  bL.value = 'RECEIPTS (DEBIT SIDE)';
  bL.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  bL.alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 4, 1, 4, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  const bR = ws.getCell(4, 5);
  bR.value = 'PAYMENTS (CREDIT SIDE)';
  bR.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  bR.alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 4, 5, 8, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  // Column Headers
  ws.getRow(5).height = 20;
  const cols = ['DATE', 'VCH NO.', 'PARTICULARS', 'AMOUNT (₹)', 'DATE', 'VCH NO.', 'PARTICULARS', 'AMOUNT (₹)'];
  const aligns: ExcelJS.Alignment['horizontal'][] = ['center', 'center', 'left', 'right', 'center', 'center', 'left', 'right'];
  cols.forEach((h, i) => {
    const c = ws.getCell(5, i + 1);
    c.value = h;
    c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: MUTED_FG } };
    c.alignment = { horizontal: aligns[i], vertical: 'middle' };
  });
  styleRangeRow(ws, 5, 1, 4, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });
  styleRangeRow(ws, 5, 5, 8, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });

  const writeCashCellGroup = (rowIdx: number, colOffset: number, entry: any, isReceipt: boolean) => {
    if (!entry || entry.isPlaceholder) return;
    const part = String(entry.particulars || entry.account_name || '-');
    const isSys = entry.voucher_no === '-' || part.startsWith('Opening Balance') || part.startsWith('Closing Balance');
    const isClosing = part.startsWith('Closing Balance');
    const amt = Number(entry.amount ?? (isReceipt ? entry.debit : entry.credit) ?? 0);

    if (isClosing) {
      styleRangeRow(ws, rowIdx, colOffset + 1, colOffset + 4, {
        fillArgb: BLUE_BG,
        bottom: grid,
        left: colOffset === 0 ? med : med,
        right: med,
        innerVertical: grid,
      });
    }

    const cDate = ws.getCell(rowIdx, colOffset + 1);
    cDate.value = entry.date ? formatDateNumeric(entry.date) : '-';
    cDate.font = { name: 'Segoe UI', size: 9, color: { argb: GRAY_FG } };
    cDate.alignment = { horizontal: 'center', vertical: 'middle' };

    const cVch = ws.getCell(rowIdx, colOffset + 2);
    cVch.value = entry.voucher_no || '-';
    cVch.font = { name: 'Consolas', size: 9, bold: !isSys, color: { argb: MUTED_FG } };
    cVch.alignment = { horizontal: 'center', vertical: 'middle' };

    const cPart = ws.getCell(rowIdx, colOffset + 3);
    const lines = part.split('\n');
    const mainPart = lines[0] || '';
    const subNarr = lines.slice(1).join('\n');
    if (isSys) {
      cPart.value = part;
      cPart.font = { name: 'Segoe UI', size: 9.5, bold: true, italic: true, color: { argb: BLUE_FG } };
    } else if (subNarr) {
      cPart.value = {
        richText: [
          { text: mainPart, font: { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: mainPart.includes('[Paid from Bank]') ? BLUE_FG : INK } } },
          { text: `\n${subNarr}`, font: { name: 'Segoe UI', size: 8.5, color: { argb: GRAY_FG } } },
        ],
      };
    } else {
      cPart.value = mainPart;
      cPart.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: mainPart.includes('[Paid from Bank]') ? BLUE_FG : INK } };
    }
    cPart.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

    const cAmt = ws.getCell(rowIdx, colOffset + 4);
    cAmt.value = amt > 0 ? amt : '-';
    cAmt.numFmt = '#,##0.00';
    cAmt.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: isSys ? BLUE_FG : isReceipt ? GREEN_FG : RED_FG } };
    cAmt.alignment = { horizontal: 'right', vertical: 'middle' };
  };

  let rowCursor = 6;
  const maxLen = Math.max(receipts.length, payments.length, 1);
  for (let i = 0; i < maxLen; i++) {
    const rec = receipts[i];
    const pay = payments[i];
    ws.getRow(rowCursor).height = estimateRowHeight([
      rec && !rec.isPlaceholder ? String(rec.particulars || '') : '',
      pay && !pay.isPlaceholder ? String(pay.particulars || '') : '',
    ], 36, 22);

    styleRangeRow(ws, rowCursor, 1, 4, { fillArgb: PAPER_BG, bottom: grid, left: med, right: med, innerVertical: grid });
    styleRangeRow(ws, rowCursor, 5, 8, { fillArgb: PAPER_BG, bottom: grid, left: med, right: med, innerVertical: grid });

    writeCashCellGroup(rowCursor, 0, rec, true);
    writeCashCellGroup(rowCursor, 4, pay, false);
    rowCursor++;
  }

  // Totals Bar
  ws.getRow(rowCursor).height = 24;
  ws.mergeCells(rowCursor, 1, rowCursor, 3);
  ws.mergeCells(rowCursor, 5, rowCursor, 7);
  styleRangeRow(ws, rowCursor, 1, 4, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });
  styleRangeRow(ws, rowCursor, 5, 8, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  const tl = ws.getCell(rowCursor, 1);
  tl.value = 'TOTAL RECEIPTS (Dr):';
  tl.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  tl.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  const tvL = ws.getCell(rowCursor, 4);
  tvL.value = Number(summary.totalReceipts || 0);
  tvL.numFmt = '₹#,##0.00';
  tvL.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: GREEN_FG } };
  tvL.alignment = { horizontal: 'right', vertical: 'middle' };
  tvL.border = { ...(tvL.border || {}), bottom: dbl };

  const tr = ws.getCell(rowCursor, 5);
  tr.value = 'TOTAL PAYMENTS (Cr):';
  tr.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  tr.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };

  const tvR = ws.getCell(rowCursor, 8);
  tvR.value = Number(summary.totalPayments || 0);
  tvR.numFmt = '₹#,##0.00';
  tvR.font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: RED_FG } };
  tvR.alignment = { horizontal: 'right', vertical: 'middle' };
  tvR.border = { ...(tvR.border || {}), bottom: dbl };

  rowCursor++;
  appendExcelSignatureAndFooter(ws, rowCursor, totalCols, schoolName, signs);
  triggerExcelDownload(wb, filename).catch(err => console.error('Excel export error:', err));
}

/**
 * CASH BOOK TAB 3 (Daily Opening & Closing Balances Log) — Exact 1:1 Print Preview Clone
 */
export function exportCashBookSummaryLog(
  accountName: string,
  dailySummaryList: any[],
  format: 'excel' | 'csv' = 'excel',
  schoolNameArg?: string,
  fileTag: string = 'Summary'
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const filename = `CashBook_Summary_${fileTag.replace(/[^a-zA-Z0-9-]/g, '_')}`;

  if (format === 'csv') {
    const rows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      ['DAILY OPENING & CLOSING BALANCES LOG'],
      [`ACCOUNT: ${accountName.toUpperCase()}`],
      ['Date', 'Opening Balance (₹)', 'Daily Receipts (₹)', 'Daily Payments (₹)', 'Closing Balance (₹)'],
    ];
    dailySummaryList.forEach(item => {
      const dStr = item.date ? formatDateDDMMYYYY(item.date) : '-';
      rows.push([
        dStr,
        `${Math.abs(Number(item.openingBalance || 0)).toFixed(2)} ${Number(item.openingBalance || 0) >= 0 ? 'Dr' : 'Cr'}`,
        Number(item.totalReceipts || 0),
        Number(item.totalPayments || 0),
        `${Math.abs(Number(item.closingBalance || 0)).toFixed(2)} ${Number(item.closingBalance || 0) >= 0 ? 'Dr' : 'Cr'}`,
      ]);
    });
    downloadCsvFile(rows, filename);
    return;
  }

  const wb = new ExcelJS.Workbook();
  const ws = createRegisterWorksheet(wb, 'Daily Summary Log', [18, 22, 20, 20, 22]);
  const totalCols = 5;
  const med: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: INK } };
  const grid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };

  ws.mergeCells(1, 1, 1, totalCols);
  ws.getRow(1).height = 18;
  ws.getCell(1, 1).value = schoolName.toUpperCase();
  ws.getCell(1, 1).font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
  styleRangeRow(ws, 1, 1, totalCols, { fillArgb: PAPER_BG, top: med, left: med, right: med });

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getRow(2).height = 24;
  ws.getCell(2, 1).value = 'DAILY OPENING & CLOSING BALANCES LOG';
  ws.getCell(2, 1).font = { name: 'Georgia', size: 13, bold: true, color: { argb: INK } };
  ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 2, 1, totalCols, { fillArgb: PAPER_BG, left: med, right: med });

  ws.mergeCells(3, 1, 3, totalCols);
  ws.getRow(3).height = 18;
  ws.getCell(3, 1).value = `ACCOUNT: ${accountName.toUpperCase()}`;
  ws.getCell(3, 1).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
  styleRangeRow(ws, 3, 1, totalCols, { fillArgb: PAPER_BG, bottom: thin, left: med, right: med });

  ws.getRow(4).height = 22;
  const hTitles = ['DATE', 'OPENING BALANCE (₹)', 'DAILY RECEIPTS (₹)', 'DAILY PAYMENTS (₹)', 'CLOSING BALANCE (₹)'];
  const hAligns: ExcelJS.Alignment['horizontal'][] = ['left', 'right', 'right', 'right', 'right'];
  hTitles.forEach((t, i) => {
    const c = ws.getCell(4, i + 1);
    c.value = t;
    c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: MUTED_FG } };
    c.alignment = { horizontal: hAligns[i], vertical: 'middle' };
  });
  styleRangeRow(ws, 4, 1, totalCols, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });

  let rIdx = 5;
  dailySummaryList.forEach(item => {
    ws.getRow(rIdx).height = 22;
    styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: WHITE_BG, bottom: grid, left: med, right: med, innerVertical: grid });
    const dStr = item.date ? formatDateDDMMYYYY(item.date) : '-';
    const op = Number(item.openingBalance || 0);
    const rec = Number(item.totalReceipts || 0);
    const pay = Number(item.totalPayments || 0);
    const cl = Number(item.closingBalance || 0);

    const c1 = ws.getCell(rIdx, 1);
    c1.value = dStr;
    c1.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
    c1.alignment = { horizontal: 'left', vertical: 'middle' };

    const c2 = ws.getCell(rIdx, 2);
    c2.value = `₹${Math.abs(op).toFixed(2)} ${op >= 0 ? 'Dr' : 'Cr'}`;
    c2.font = { name: 'Consolas', size: 9.5, color: { argb: op < 0 ? RED_FG : INK } };
    c2.alignment = { horizontal: 'right', vertical: 'middle' };

    const c3 = ws.getCell(rIdx, 3);
    c3.value = rec;
    c3.numFmt = '₹#,##0.00';
    c3.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: GREEN_FG } };
    c3.alignment = { horizontal: 'right', vertical: 'middle' };

    const c4 = ws.getCell(rIdx, 4);
    c4.value = pay;
    c4.numFmt = '₹#,##0.00';
    c4.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: RED_FG } };
    c4.alignment = { horizontal: 'right', vertical: 'middle' };

    const c5 = ws.getCell(rIdx, 5);
    c5.value = `₹${Math.abs(cl).toFixed(2)} ${cl >= 0 ? 'Dr' : 'Cr'}`;
    c5.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: cl < 0 ? RED_FG : INK } };
    c5.alignment = { horizontal: 'right', vertical: 'middle' };

    rIdx++;
  });

  appendExcelSignatureAndFooter(ws, rIdx, totalCols, schoolName, signs);
  triggerExcelDownload(wb, filename).catch(err => console.error('Excel export error:', err));
}

function makeUniqueSheetName(rawName: string, usedNames: Set<string>): string {
  const cleaned = String(rawName || 'Ledger')
    .replace(/[\\/*?:[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Ledger';
  let candidate = cleaned.substring(0, 31).trim() || 'Ledger';
  if (!usedNames.has(candidate.toLowerCase())) {
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }
  let counter = 2;
  while (true) {
    const suffix = ` (${counter})`;
    candidate = `${cleaned.substring(0, Math.max(31 - suffix.length, 1)).trim()}${suffix}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter++;
  }
}

interface LedgerSheetInput {
  sheetName: string;
  accountName: string;
  accountCode: string;
  groupName: string;
  fromDate: string;
  toDate: string;
  openingBalance: number;
  closingBalance: number;
  entries: any[];
  schoolName: string;
  signs: PrintSignatureOptions;
  variant?: 'ledger' | 'bankbook';
  accountFlags?: { is_cash?: number | boolean; is_bank?: number | boolean };
}

function writeLedgerWorksheet(wb: ExcelJS.Workbook, opts: LedgerSheetInput) {
  const {
    sheetName,
    accountName,
    accountCode,
    groupName,
    fromDate,
    toDate,
    openingBalance,
    closingBalance,
    entries,
    schoolName,
    signs,
    variant = 'ledger',
    accountFlags,
  } = opts;

  const isBankBook = variant === 'bankbook';
  const ws = createRegisterWorksheet(
    wb,
    sheetName,
    isBankBook ? [13, 13, 44, 15, 15, 18] : [13, 44, 13, 15, 15, 18]
  );
  const totalCols = 6;
  const med: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: INK } };
  const grid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };
  const dbl: ExcelJS.Border = { style: 'double', color: { argb: INK } };

  const titleLine = isBankBook ? `BANK BOOK - ${accountName.toUpperCase()}` : accountName.toUpperCase();
  const subLine = isBankBook
    ? `BANK ACCOUNTS | PERIOD: ${fromDate} TO ${toDate}`
    : `ACCOUNT CODE: ${accountCode} | ${groupName.toUpperCase()}`;

  // Header Box
  ws.mergeCells(1, 1, 1, totalCols);
  ws.getRow(1).height = 20;
  ws.getCell(1, 1).value = schoolName.toUpperCase();
  ws.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
  styleRangeRow(ws, 1, 1, totalCols, { fillArgb: PAPER_BG, top: med, left: med, right: med });

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getRow(2).height = 24;
  ws.getCell(2, 1).value = titleLine;
  ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: INK } };
  ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 2, 1, totalCols, { fillArgb: PAPER_BG, left: med, right: med });

  ws.mergeCells(3, 1, 3, totalCols);
  ws.getRow(3).height = 18;
  ws.getCell(3, 1).value = subLine;
  ws.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
  styleRangeRow(ws, 3, 1, totalCols, { fillArgb: PAPER_BG, bottom: thin, left: med, right: med });

  // Column Header Row
  ws.getRow(4).height = 22;
  const hTitles = isBankBook
    ? ['DATE', 'VCH NO.', 'PARTICULARS', 'RECEIPT (₹)', 'PAYMENT (₹)', 'BALANCE (₹)']
    : ['DATE', 'PARTICULARS', 'VCH NO.', 'DEBIT (₹)', 'CREDIT (₹)', 'BALANCE (₹)'];
  const hAligns: ExcelJS.Alignment['horizontal'][] = isBankBook
    ? ['left', 'center', 'left', 'right', 'right', 'right']
    : ['left', 'left', 'center', 'right', 'right', 'right'];
  hTitles.forEach((h, i) => {
    const c = ws.getCell(4, i + 1);
    c.value = h;
    c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: INK } };
    c.alignment = { horizontal: hAligns[i], vertical: 'middle' };
  });
  styleRangeRow(ws, 4, 1, totalCols, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });

  // Row 5: Opening Balance
  ws.getRow(5).height = 22;
  styleRangeRow(ws, 5, 1, totalCols, { fillArgb: OPENING_BG, bottom: grid, left: med, right: med, innerVertical: grid });
  const opText = isBankBook
    ? Number(openingBalance || 0).toFixed(2)
    : `${Math.abs(openingBalance || 0).toFixed(2)} ${(openingBalance || 0) >= 0 ? 'Dr' : 'Cr'}`;

  const opCol = isBankBook ? 3 : 2;
  const vchCol = isBankBook ? 2 : 3;
  ws.getCell(5, 1).value = '-';
  ws.getCell(5, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(5, vchCol).value = '-';
  ws.getCell(5, vchCol).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell(5, opCol).value = 'OPENING BALANCE';
  ws.getCell(5, opCol).font = { name: 'Segoe UI', size: 9, bold: true, italic: true, color: { argb: INK } };
  ws.getCell(5, opCol).alignment = { horizontal: 'left', vertical: 'middle' };
  ws.getCell(5, 4).value = '-';
  ws.getCell(5, 4).alignment = { horizontal: 'right', vertical: 'middle' };
  ws.getCell(5, 5).value = '-';
  ws.getCell(5, 5).alignment = { horizontal: 'right', vertical: 'middle' };
  ws.getCell(5, 6).value = opText;
  ws.getCell(5, 6).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: INK } };
  ws.getCell(5, 6).alignment = { horizontal: 'right', vertical: 'middle' };

  let rIdx = 6;
  let totalDebit = 0;
  let totalCredit = 0;

  if (entries.length === 0) {
    ws.getRow(rIdx).height = 24;
    ws.mergeCells(rIdx, 1, rIdx, totalCols);
    const emptyCell = ws.getCell(rIdx, 1);
    emptyCell.value = 'No transactions found for this account.';
    emptyCell.font = { name: 'Segoe UI', size: 9, italic: true, color: { argb: GRAY_FG } };
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: WHITE_BG, bottom: grid, left: med, right: med });
    rIdx++;
  } else {
    entries.forEach(e => {
      const dr = Number(e.debit || 0);
      const cr = Number(e.credit || 0);
      totalDebit += dr;
      totalCredit += cr;

      const narrText = String(e.narration || e.voucher_narration || '').trim();
      const partText = String(e.particulars || '').trim();
      let modeTag = '';
      let modeColor = BLUE_FG;
      if (!isBankBook && !accountFlags?.is_cash && !accountFlags?.is_bank && e.type === 'PAYMENT') {
        if (e.opposing_is_bank === 1) {
          modeTag = ` [Paid from Bank${e.opposing_account_name ? ` (${e.opposing_account_name})` : ''}]`;
          modeColor = BLUE_FG;
        } else if (e.opposing_is_cash === 1) {
          modeTag = ' [Paid in Cash]';
          modeColor = GREEN_FG;
        }
      }

      const combinedText = [e.type || '', modeTag, partText, narrText ? `Narration: ${narrText}` : ''].filter(Boolean).join('\n');
      ws.getRow(rIdx).height = estimateRowHeight([combinedText], 40, 24);
      styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: WHITE_BG, bottom: grid, left: med, right: med, innerVertical: grid });

      const cDate = ws.getCell(rIdx, 1);
      cDate.value = formatDateNumeric(e.date);
      cDate.font = { name: 'Consolas', size: 9, color: { argb: INK } };
      cDate.alignment = { horizontal: 'left', vertical: 'middle' };

      const cVch = ws.getCell(rIdx, vchCol);
      cVch.value = e.voucher_no || '-';
      cVch.font = { name: 'Consolas', size: 9, bold: true, color: { argb: INK } };
      cVch.alignment = { horizontal: 'center', vertical: 'middle' };

      const richRuns: ExcelJS.RichText[] = [];
      if (e.type) {
        richRuns.push({ text: String(e.type).toUpperCase(), font: { name: 'Segoe UI', size: 9, bold: true, color: { argb: INK } } });
      }
      if (modeTag) {
        richRuns.push({ text: modeTag, font: { name: 'Segoe UI', size: 8, bold: true, color: { argb: modeColor } } });
      }
      if (partText) {
        richRuns.push({ text: (richRuns.length ? '\n' : '') + partText, font: { name: 'Segoe UI', size: 9, color: { argb: INK } } });
      }
      if (narrText) {
        richRuns.push({ text: (richRuns.length ? '\n' : '') + 'NARRATION: ', font: { name: 'Segoe UI', size: 8, bold: true, color: { argb: GRAY_FG } } });
        richRuns.push({ text: narrText, font: { name: 'Segoe UI', size: 8.5, italic: true, color: { argb: MUTED_FG } } });
      }

      const cPart = ws.getCell(rIdx, opCol);
      cPart.value = richRuns.length ? { richText: richRuns } : '-';
      cPart.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

      const cDr = ws.getCell(rIdx, 4);
      cDr.value = dr > 0 ? dr : '-';
      cDr.numFmt = '#,##0.00';
      cDr.font = { name: 'Consolas', size: 9.5, bold: isBankBook && dr > 0, color: { argb: isBankBook && dr > 0 ? GREEN_FG : INK } };
      cDr.alignment = { horizontal: 'right', vertical: 'middle' };

      const cCr = ws.getCell(rIdx, 5);
      cCr.value = cr > 0 ? cr : '-';
      cCr.numFmt = '#,##0.00';
      cCr.font = { name: 'Consolas', size: 9.5, bold: isBankBook && cr > 0, color: { argb: isBankBook && cr > 0 ? RED_FG : INK } };
      cCr.alignment = { horizontal: 'right', vertical: 'middle' };

      const cBal = ws.getCell(rIdx, 6);
      cBal.value = isBankBook
        ? Number(e.balance || 0).toFixed(2)
        : `${Math.abs(e.balance || 0).toFixed(2)} ${(e.balance || 0) >= 0 ? 'Dr' : 'Cr'}`;
      cBal.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: INK } };
      cBal.alignment = { horizontal: 'right', vertical: 'middle' };

      rIdx++;
    });
  }

  // Total Row
  ws.getRow(rIdx).height = 24;
  ws.mergeCells(rIdx, 1, rIdx, 3);
  styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: THEAD_BG, top: med, bottom: thin, left: med, right: med, innerVertical: grid });

  const tLabel = ws.getCell(rIdx, 1);
  tLabel.value = 'TOTAL:';
  tLabel.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  tLabel.alignment = { horizontal: 'right', vertical: 'middle' };

  const tDr = ws.getCell(rIdx, 4);
  tDr.value = totalDebit;
  tDr.numFmt = '#,##0.00';
  tDr.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: isBankBook ? GREEN_FG : INK } };
  tDr.alignment = { horizontal: 'right', vertical: 'middle' };

  const tCr = ws.getCell(rIdx, 5);
  tCr.value = totalCredit;
  tCr.numFmt = '#,##0.00';
  tCr.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: isBankBook ? RED_FG : INK } };
  tCr.alignment = { horizontal: 'right', vertical: 'middle' };

  const tClose = ws.getCell(rIdx, 6);
  tClose.value = isBankBook
    ? Number(closingBalance || 0).toFixed(2)
    : `${Math.abs(closingBalance || 0).toFixed(2)} ${(closingBalance || 0) >= 0 ? 'Dr' : 'Cr'}`;
  tClose.font = { name: 'Consolas', size: 10, bold: true, color: { argb: INK } };
  tClose.alignment = { horizontal: 'right', vertical: 'middle' };
  tClose.border = { ...(tClose.border || {}), bottom: dbl };

  rIdx++;
  appendExcelSignatureAndFooter(ws, rIdx, totalCols, schoolName, signs);
}

/**
 * GENERAL LEDGER & BANK BOOK — Exact 1:1 Print Preview Visual Clone
 */
export function exportLedger(
  accountName: string,
  accountCode: string,
  groupName: string,
  fromDate: string,
  toDate: string,
  openingBalance: number,
  closingBalance: number,
  entries: any[],
  format: 'excel' | 'csv' = 'excel',
  schoolNameArg?: string,
  variant: 'ledger' | 'bankbook' = 'ledger',
  accountFlags?: { is_cash?: number | boolean; is_bank?: number | boolean }
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const isBankBook = variant === 'bankbook';
  const prefix = isBankBook ? 'BankBook' : 'Ledger';
  const filename = `${prefix}_${accountName.replace(/[^a-zA-Z0-9]/g, '_')}`;

  if (format === 'csv') {
    const titleLine = isBankBook ? `BANK BOOK - ${accountName.toUpperCase()}` : accountName.toUpperCase();
    const subLine = isBankBook ? `BANK ACCOUNTS | PERIOD: ${fromDate} TO ${toDate}` : `ACCOUNT CODE: ${accountCode} | ${groupName.toUpperCase()}`;
    const opText = isBankBook ? Number(openingBalance || 0).toFixed(2) : `${Math.abs(openingBalance || 0).toFixed(2)} ${(openingBalance || 0) >= 0 ? 'Dr' : 'Cr'}`;
    const rows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      [titleLine],
      [subLine],
      isBankBook
        ? ['Date', 'Vch No.', 'Particulars', 'Receipt (₹)', 'Payment (₹)', 'Balance (₹)']
        : ['Date', 'Particulars', 'Vch No.', 'Debit (₹)', 'Credit (₹)', 'Balance (₹)'],
      isBankBook ? ['-', '-', 'OPENING BALANCE', '-', '-', opText] : ['-', 'OPENING BALANCE', '-', '-', '-', opText],
    ];
    let tDr = 0;
    let tCr = 0;
    entries.forEach(e => {
      const dr = Number(e.debit || 0);
      const cr = Number(e.credit || 0);
      tDr += dr;
      tCr += cr;
      const details = [e.type || '', e.particulars || '', e.narration || e.voucher_narration ? `Narration: ${e.narration || e.voucher_narration}` : ''].filter(Boolean).join('\n') || '-';
      const bal = isBankBook ? Number(e.balance || 0).toFixed(2) : `${Math.abs(e.balance || 0).toFixed(2)} ${(e.balance || 0) >= 0 ? 'Dr' : 'Cr'}`;
      rows.push(isBankBook ? [formatDateNumeric(e.date), e.voucher_no || '-', details, dr > 0 ? dr : '-', cr > 0 ? cr : '-', bal] : [formatDateNumeric(e.date), details, e.voucher_no || '-', dr > 0 ? dr : '-', cr > 0 ? cr : '-', bal]);
    });
    const closeText = isBankBook ? Number(closingBalance || 0).toFixed(2) : `${Math.abs(closingBalance || 0).toFixed(2)} ${(closingBalance || 0) >= 0 ? 'Dr' : 'Cr'}`;
    rows.push(['TOTAL:', '', '', tDr, tCr, closeText]);
    downloadCsvFile(rows, filename);
    return;
  }

  const wb = new ExcelJS.Workbook();
  writeLedgerWorksheet(wb, {
    sheetName: isBankBook ? 'Bank Book' : 'Ledger',
    accountName,
    accountCode,
    groupName,
    fromDate,
    toDate,
    openingBalance,
    closingBalance,
    entries,
    schoolName,
    signs,
    variant,
    accountFlags,
  });
  triggerExcelDownload(wb, filename).catch(err => console.error('Excel export error:', err));
}

/**
 * ALL GENERAL LEDGERS IN ONE WORKBOOK — Summary Index + Separate Styled Worksheet per Account
 */
export async function exportAllLedgersExcel(
  ledgers: Array<{
    account: {
      code: string;
      name: string;
      group_name?: string;
      opening_balance?: number;
      opening_balance_type?: string;
      is_cash?: number | boolean;
      is_bank?: number | boolean;
    };
    entries: any[];
  }>,
  schoolNameArg?: string
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const wb = new ExcelJS.Workbook();
  const usedNames = new Set<string>(['summary index']);

  const prepared = ledgers.map(item => {
    const acc = item.account;
    const opRaw = Number(acc.opening_balance || 0);
    const opType = acc.opening_balance_type || 'Dr';
    const opSigned = opType === 'Dr' ? opRaw : -opRaw;
    let running = opSigned;
    let totalDr = 0;
    let totalCr = 0;
    const entriesWithBal = (item.entries || []).map(e => {
      const dr = Number(e.debit || 0);
      const cr = Number(e.credit || 0);
      totalDr += dr;
      totalCr += cr;
      running += dr - cr;
      return { ...e, balance: running };
    });
    const sheetName = makeUniqueSheetName(`${acc.code ? `${acc.code} ` : ''}${acc.name}`, usedNames);
    return { acc, opSigned, closing: running, totalDr, totalCr, entriesWithBal, sheetName };
  });

  // Sheet 1: Summary Index with clickable sheet links
  const idxWs = createRegisterWorksheet(wb, 'Summary Index', [12, 34, 22, 18, 16, 16, 18, 10]);
  const totalCols = 8;
  const med: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: INK } };
  const grid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };
  const dbl: ExcelJS.Border = { style: 'double', color: { argb: INK } };

  idxWs.mergeCells(1, 1, 1, totalCols);
  idxWs.getRow(1).height = 20;
  idxWs.getCell(1, 1).value = schoolName.toUpperCase();
  idxWs.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: MUTED_FG } };
  idxWs.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
  styleRangeRow(idxWs, 1, 1, totalCols, { fillArgb: PAPER_BG, top: med, left: med, right: med });

  idxWs.mergeCells(2, 1, 2, totalCols);
  idxWs.getRow(2).height = 24;
  idxWs.getCell(2, 1).value = 'ALL GENERAL LEDGERS — MASTER INDEX';
  idxWs.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: INK } };
  idxWs.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(idxWs, 2, 1, totalCols, { fillArgb: PAPER_BG, left: med, right: med });

  idxWs.mergeCells(3, 1, 3, totalCols);
  idxWs.getRow(3).height = 18;
  idxWs.getCell(3, 1).value = `TOTAL ACTIVE ACCOUNTS: ${prepared.length} | GENERATED ON: ${formatDateDDMMYYYY(new Date())} (Click any Account Name to open its Ledger sheet)`;
  idxWs.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: MUTED_FG } };
  idxWs.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
  styleRangeRow(idxWs, 3, 1, totalCols, { fillArgb: PAPER_BG, bottom: thin, left: med, right: med });

  idxWs.getRow(4).height = 22;
  const idxHeaders = ['CODE', 'ACCOUNT NAME (OPEN SHEET)', 'GROUP', 'OPENING BAL', 'TOTAL DEBIT (₹)', 'TOTAL CREDIT (₹)', 'CLOSING BAL', 'ENTRIES'];
  const idxAligns: ExcelJS.Alignment['horizontal'][] = ['left', 'left', 'left', 'right', 'right', 'right', 'right', 'center'];
  idxHeaders.forEach((h, i) => {
    const c = idxWs.getCell(4, i + 1);
    c.value = h;
    c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: INK } };
    c.alignment = { horizontal: idxAligns[i], vertical: 'middle' };
  });
  styleRangeRow(idxWs, 4, 1, totalCols, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });

  let rIdx = 5;
  let grandDr = 0;
  let grandCr = 0;
  let grandEntries = 0;

  prepared.forEach(p => {
    grandDr += p.totalDr;
    grandCr += p.totalCr;
    grandEntries += p.entriesWithBal.length;

    idxWs.getRow(rIdx).height = 21;
    styleRangeRow(idxWs, rIdx, 1, totalCols, { fillArgb: WHITE_BG, bottom: grid, left: med, right: med, innerVertical: grid });

    const c1 = idxWs.getCell(rIdx, 1);
    c1.value = p.acc.code || '-';
    c1.font = { name: 'Consolas', size: 9, color: { argb: GRAY_FG } };
    c1.alignment = { horizontal: 'left', vertical: 'middle' };

    const c2 = idxWs.getCell(rIdx, 2);
    c2.value = { text: p.acc.name, hyperlink: `#'${p.sheetName.replace(/'/g, "''")}'!A1` };
    c2.font = { name: 'Segoe UI', size: 9.5, bold: true, underline: true, color: { argb: BLUE_FG } };
    c2.alignment = { horizontal: 'left', vertical: 'middle' };

    const c3 = idxWs.getCell(rIdx, 3);
    c3.value = p.acc.group_name || 'General';
    c3.font = { name: 'Segoe UI', size: 8.5, color: { argb: MUTED_FG } };
    c3.alignment = { horizontal: 'left', vertical: 'middle' };

    const c4 = idxWs.getCell(rIdx, 4);
    c4.value = `${Math.abs(p.opSigned).toFixed(2)} ${p.opSigned >= 0 ? 'Dr' : 'Cr'}`;
    c4.font = { name: 'Consolas', size: 9, color: { argb: INK } };
    c4.alignment = { horizontal: 'right', vertical: 'middle' };

    const c5 = idxWs.getCell(rIdx, 5);
    c5.value = p.totalDr > 0 ? p.totalDr : '-';
    c5.numFmt = '#,##0.00';
    c5.font = { name: 'Consolas', size: 9, color: { argb: INK } };
    c5.alignment = { horizontal: 'right', vertical: 'middle' };

    const c6 = idxWs.getCell(rIdx, 6);
    c6.value = p.totalCr > 0 ? p.totalCr : '-';
    c6.numFmt = '#,##0.00';
    c6.font = { name: 'Consolas', size: 9, color: { argb: INK } };
    c6.alignment = { horizontal: 'right', vertical: 'middle' };

    const c7 = idxWs.getCell(rIdx, 7);
    c7.value = `${Math.abs(p.closing).toFixed(2)} ${p.closing >= 0 ? 'Dr' : 'Cr'}`;
    c7.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: INK } };
    c7.alignment = { horizontal: 'right', vertical: 'middle' };

    const c8 = idxWs.getCell(rIdx, 8);
    c8.value = p.entriesWithBal.length;
    c8.font = { name: 'Consolas', size: 9, color: { argb: GRAY_FG } };
    c8.alignment = { horizontal: 'center', vertical: 'middle' };

    rIdx++;
  });

  // Master Index Totals
  idxWs.getRow(rIdx).height = 24;
  idxWs.mergeCells(rIdx, 1, rIdx, 4);
  styleRangeRow(idxWs, rIdx, 1, totalCols, { fillArgb: THEAD_BG, top: med, bottom: thin, left: med, right: med, innerVertical: grid });
  const mLabel = idxWs.getCell(rIdx, 1);
  mLabel.value = 'GRAND TOTAL (ALL LEDGERS):';
  mLabel.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  mLabel.alignment = { horizontal: 'right', vertical: 'middle' };

  const mDr = idxWs.getCell(rIdx, 5);
  mDr.value = grandDr;
  mDr.numFmt = '#,##0.00';
  mDr.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: INK } };
  mDr.alignment = { horizontal: 'right', vertical: 'middle' };
  mDr.border = { ...(mDr.border || {}), bottom: dbl };

  const mCr = idxWs.getCell(rIdx, 6);
  mCr.value = grandCr;
  mCr.numFmt = '#,##0.00';
  mCr.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: INK } };
  mCr.alignment = { horizontal: 'right', vertical: 'middle' };
  mCr.border = { ...(mCr.border || {}), bottom: dbl };

  idxWs.getCell(rIdx, 7).value = `${prepared.length} Accounts`;
  idxWs.getCell(rIdx, 7).font = { name: 'Consolas', size: 9, bold: true, color: { argb: INK } };
  idxWs.getCell(rIdx, 7).alignment = { horizontal: 'right', vertical: 'middle' };

  idxWs.getCell(rIdx, 8).value = grandEntries;
  idxWs.getCell(rIdx, 8).font = { name: 'Consolas', size: 9, bold: true, color: { argb: INK } };
  idxWs.getCell(rIdx, 8).alignment = { horizontal: 'center', vertical: 'middle' };

  rIdx++;
  appendExcelSignatureAndFooter(idxWs, rIdx, totalCols, schoolName, signs);

  // Separate 1:1 Print-Preview Styled Sheet for Every Ledger Account
  prepared.forEach(p => {
    writeLedgerWorksheet(wb, {
      sheetName: p.sheetName,
      accountName: p.acc.name,
      accountCode: p.acc.code || '-',
      groupName: p.acc.group_name || 'Account',
      fromDate: p.entriesWithBal.length > 0 ? p.entriesWithBal[0].date : 'Start',
      toDate: p.entriesWithBal.length > 0 ? p.entriesWithBal[p.entriesWithBal.length - 1].date : 'Current',
      openingBalance: p.opSigned,
      closingBalance: p.closing,
      entries: p.entriesWithBal,
      schoolName,
      signs,
      variant: 'ledger',
      accountFlags: { is_cash: p.acc.is_cash, is_bank: p.acc.is_bank },
    });
  });

  const stamp = new Date().toISOString().split('T')[0];
  await triggerExcelDownload(wb, `All_Ledgers_${stamp}`);
}

/**
 * TRIAL BALANCE — Exact 1:1 Print Preview Visual Clone
 */
export function exportTrialBalance(
  rowsData: any[],
  totalDebit: number,
  totalCredit: number,
  asOnDate: string,
  format: 'excel' | 'csv' = 'excel',
  schoolNameArg?: string
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;
  const diffAmount = Math.abs(totalDebit - totalCredit);
  const adjustedTotalDebit = Math.max(totalDebit, totalCredit);
  const adjustedTotalCredit = Math.max(totalDebit, totalCredit);
  const filename = `TrialBalance_${asOnDate.replace(/[^0-9-]/g, '')}`;

  const grouped: Record<string, any[]> = {};
  rowsData.forEach(r => {
    const g = r.group_name || 'General';
    if (!grouped[g]) grouped[g] = [];
    grouped[g].push(r);
  });

  if (format === 'csv') {
    const rows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      ['TRIAL BALANCE (तलपट)'],
      [`AS OF: ${asOnDate}`],
      ['Code', 'Account Name', 'Debit Balance (₹)', 'Credit Balance (₹)'],
    ];
    Object.keys(grouped).forEach(g => {
      rows.push([g.toUpperCase(), '', '', '']);
      grouped[g].forEach(r => {
        const dr = Number(r.debit || 0);
        const cr = Number(r.credit || 0);
        rows.push([r.code || '-', r.name || '-', dr > 0 ? dr : '-', cr > 0 ? cr : '-']);
      });
    });
    if (!isBalanced) {
      rows.push(['-', 'Difference in Opening Balances (प्रारंभिक शेष में अंतर)', totalDebit < totalCredit ? diffAmount : '-', totalDebit > totalCredit ? diffAmount : '-']);
    }
    rows.push(['GRAND TOTAL', '', adjustedTotalDebit, adjustedTotalCredit]);
    rows.push([isBalanced ? '● TRIAL BALANCE IS MATCHED' : '▲ BALANCED VIA OPENING BALANCE DIFFERENCE', '', '', '']);
    downloadCsvFile(rows, filename);
    return;
  }

  const wb = new ExcelJS.Workbook();
  const ws = createRegisterWorksheet(wb, 'Trial Balance', [14, 46, 22, 22]);
  const totalCols = 4;
  const med: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: INK } };
  const grid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };
  const dbl: ExcelJS.Border = { style: 'double', color: { argb: INK } };

  // Header Box
  ws.mergeCells(1, 1, 1, totalCols);
  ws.getRow(1).height = 20;
  ws.getCell(1, 1).value = schoolName.toUpperCase();
  ws.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
  styleRangeRow(ws, 1, 1, totalCols, { fillArgb: PAPER_BG, top: med, left: med, right: med });

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getRow(2).height = 24;
  ws.getCell(2, 1).value = 'TRIAL BALANCE (तलपट)';
  ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: INK } };
  ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 2, 1, totalCols, { fillArgb: PAPER_BG, left: med, right: med });

  ws.mergeCells(3, 1, 3, totalCols);
  ws.getRow(3).height = 18;
  ws.getCell(3, 1).value = `AS OF: ${asOnDate}`;
  ws.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
  styleRangeRow(ws, 3, 1, totalCols, { fillArgb: PAPER_BG, bottom: thin, left: med, right: med });

  // Column Header
  ws.getRow(4).height = 22;
  const cols = ['CODE', 'ACCOUNT NAME', 'DEBIT BALANCE (₹)', 'CREDIT BALANCE (₹)'];
  const aligns: ExcelJS.Alignment['horizontal'][] = ['left', 'left', 'right', 'right'];
  cols.forEach((h, i) => {
    const c = ws.getCell(4, i + 1);
    c.value = h;
    c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: INK } };
    c.alignment = { horizontal: aligns[i], vertical: 'middle' };
  });
  styleRangeRow(ws, 4, 1, totalCols, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });

  let rIdx = 5;
  Object.keys(grouped).forEach(groupName => {
    ws.getRow(rIdx).height = 20;
    ws.mergeCells(rIdx, 1, rIdx, totalCols);
    const gc = ws.getCell(rIdx, 1);
    gc.value = groupName.toUpperCase();
    gc.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: INK } };
    gc.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: BANNER_BG, top: grid, bottom: grid, left: med, right: med });
    rIdx++;

    grouped[groupName].forEach(r => {
      ws.getRow(rIdx).height = 21;
      styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: WHITE_BG, bottom: grid, left: med, right: med, innerVertical: grid });

      const dr = Number(r.debit || 0);
      const cr = Number(r.credit || 0);

      const cCode = ws.getCell(rIdx, 1);
      cCode.value = r.code || '-';
      cCode.font = { name: 'Consolas', size: 9, color: { argb: GRAY_FG } };
      cCode.alignment = { horizontal: 'left', vertical: 'middle' };

      const cName = ws.getCell(rIdx, 2);
      cName.value = r.name || '-';
      cName.font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
      cName.alignment = { horizontal: 'left', vertical: 'middle' };

      const cDr = ws.getCell(rIdx, 3);
      cDr.value = dr > 0 ? dr : '-';
      cDr.numFmt = '#,##0.00';
      cDr.font = { name: 'Consolas', size: 9.5, color: { argb: INK } };
      cDr.alignment = { horizontal: 'right', vertical: 'middle' };

      const cCr = ws.getCell(rIdx, 4);
      cCr.value = cr > 0 ? cr : '-';
      cCr.numFmt = '#,##0.00';
      cCr.font = { name: 'Consolas', size: 9.5, color: { argb: INK } };
      cCr.alignment = { horizontal: 'right', vertical: 'middle' };

      rIdx++;
    });
  });

  if (!isBalanced) {
    ws.getRow(rIdx).height = 22;
    styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: AMBER_BG, top: thin, bottom: grid, left: med, right: med, innerVertical: grid });

    ws.getCell(rIdx, 1).value = '-';
    ws.getCell(rIdx, 1).font = { name: 'Consolas', size: 9, color: { argb: AMBER_FG } };

    const dName = ws.getCell(rIdx, 2);
    dName.value = 'Difference in Opening Balances (प्रारंभिक शेष में अंतर)';
    dName.font = { name: 'Segoe UI', size: 9.5, bold: true, italic: true, color: { argb: AMBER_FG } };
    dName.alignment = { horizontal: 'left', vertical: 'middle' };

    const dDr = ws.getCell(rIdx, 3);
    dDr.value = totalDebit < totalCredit ? diffAmount : '-';
    dDr.numFmt = '#,##0.00';
    dDr.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: AMBER_FG } };
    dDr.alignment = { horizontal: 'right', vertical: 'middle' };

    const dCr = ws.getCell(rIdx, 4);
    dCr.value = totalDebit > totalCredit ? diffAmount : '-';
    dCr.numFmt = '#,##0.00';
    dCr.font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: AMBER_FG } };
    dCr.alignment = { horizontal: 'right', vertical: 'middle' };

    rIdx++;
  }

  // Grand Total Row
  ws.getRow(rIdx).height = 24;
  ws.mergeCells(rIdx, 1, rIdx, 2);
  styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: THEAD_BG, top: med, bottom: thin, left: med, right: med, innerVertical: grid });

  const gtLabel = ws.getCell(rIdx, 1);
  gtLabel.value = 'GRAND TOTAL';
  gtLabel.font = { name: 'Georgia', size: 10, bold: true, italic: true, color: { argb: INK } };
  gtLabel.alignment = { horizontal: 'right', vertical: 'middle' };

  const gtDr = ws.getCell(rIdx, 3);
  gtDr.value = adjustedTotalDebit;
  gtDr.numFmt = '#,##0.00';
  gtDr.font = { name: 'Consolas', size: 10, bold: true, color: { argb: INK } };
  gtDr.alignment = { horizontal: 'right', vertical: 'middle' };

  const gtCr = ws.getCell(rIdx, 4);
  gtCr.value = adjustedTotalCredit;
  gtCr.numFmt = '#,##0.00';
  gtCr.font = { name: 'Consolas', size: 10, bold: true, color: { argb: INK } };
  gtCr.alignment = { horizontal: 'right', vertical: 'middle' };
  gtCr.border = { ...(gtCr.border || {}), bottom: dbl };
  rIdx++;

  // Status Banner Row
  ws.getRow(rIdx).height = 20;
  ws.mergeCells(rIdx, 1, rIdx, totalCols);
  const stCell = ws.getCell(rIdx, 1);
  stCell.value = isBalanced ? '● TRIAL BALANCE IS MATCHED' : '▲ BALANCED VIA OPENING BALANCE DIFFERENCE';
  stCell.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: isBalanced ? MATCH_FG : WARN_FG } };
  stCell.alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, rIdx, 1, totalCols, {
    fillArgb: isBalanced ? MATCH_BG : WARN_BG,
    top: thin,
    bottom: thin,
    left: med,
    right: med,
  });
  rIdx++;

  appendExcelSignatureAndFooter(ws, rIdx, totalCols, schoolName, signs);
  triggerExcelDownload(wb, filename).catch(err => console.error('Excel export error:', err));
}

interface DualStatementRow {
  label: string;
  amount: number | null;
  subLabel?: string;
  isSection?: boolean;
  isBold?: boolean;
  tone?: 'green' | 'red' | 'blue' | 'ink' | 'amber';
}

function writeDualStatementWorksheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  schoolName: string,
  title: string,
  subtitle: string,
  leftTitle: string,
  rightTitle: string,
  leftRows: DualStatementRow[],
  rightRows: DualStatementRow[],
  leftTotalLabel: string,
  leftTotalVal: number,
  rightTotalLabel: string,
  rightTotalVal: number,
  statusText: string,
  isOk: boolean,
  signs: PrintSignatureOptions
) {
  const ws = createRegisterWorksheet(wb, sheetName, [42, 18, 42, 18]);
  const totalCols = 4;
  const med: ExcelJS.Border = { style: 'medium', color: { argb: INK } };
  const thin: ExcelJS.Border = { style: 'thin', color: { argb: INK } };
  const grid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };
  const dbl: ExcelJS.Border = { style: 'double', color: { argb: INK } };

  ws.mergeCells(1, 1, 1, totalCols);
  ws.getRow(1).height = 20;
  ws.getCell(1, 1).value = schoolName.toUpperCase();
  ws.getCell(1, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'bottom' };
  styleRangeRow(ws, 1, 1, totalCols, { fillArgb: PAPER_BG, top: med, left: med, right: med });

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getRow(2).height = 24;
  ws.getCell(2, 1).value = title.toUpperCase();
  ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: INK } };
  ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 2, 1, totalCols, { fillArgb: PAPER_BG, left: med, right: med });

  ws.mergeCells(3, 1, 3, totalCols);
  ws.getRow(3).height = 18;
  ws.getCell(3, 1).value = subtitle.toUpperCase();
  ws.getCell(3, 1).font = { name: 'Consolas', size: 9, bold: true, color: { argb: MUTED_FG } };
  ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'top' };
  styleRangeRow(ws, 3, 1, totalCols, { fillArgb: PAPER_BG, bottom: thin, left: med, right: med });

  ws.mergeCells(4, 1, 4, 2);
  ws.mergeCells(4, 3, 4, 4);
  ws.getRow(4).height = 22;
  ws.getCell(4, 1).value = leftTitle.toUpperCase();
  ws.getCell(4, 1).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  ws.getCell(4, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 4, 1, 2, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  ws.getCell(4, 3).value = rightTitle.toUpperCase();
  ws.getCell(4, 3).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  ws.getCell(4, 3).alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, 4, 3, 4, { fillArgb: BANNER_BG, top: thin, bottom: thin, left: med, right: med });

  ws.getRow(5).height = 20;
  ['PARTICULARS', 'AMOUNT (₹)', 'PARTICULARS', 'AMOUNT (₹)'].forEach((h, i) => {
    const c = ws.getCell(5, i + 1);
    c.value = h;
    c.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: MUTED_FG } };
    c.alignment = { horizontal: i % 2 === 0 ? 'left' : 'right', vertical: 'middle' };
  });
  styleRangeRow(ws, 5, 1, 2, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });
  styleRangeRow(ws, 5, 3, 4, { fillArgb: THEAD_BG, bottom: thin, left: med, right: med, innerVertical: grid });

  const toneColor = (tone?: DualStatementRow['tone']) => {
    if (tone === 'green') return GREEN_FG;
    if (tone === 'red') return RED_FG;
    if (tone === 'blue') return BLUE_FG;
    if (tone === 'amber') return WARN_FG;
    return INK;
  };

  let rIdx = 6;
  const maxRows = Math.max(leftRows.length, rightRows.length, 1);
  for (let i = 0; i < maxRows; i++) {
    const L = leftRows[i];
    const R = rightRows[i];
    ws.getRow(rIdx).height = 21;
    styleRangeRow(ws, rIdx, 1, 2, {
      fillArgb: L?.isSection ? BANNER_BG : L?.tone === 'amber' ? WARN_BG : WHITE_BG,
      bottom: grid, left: med, right: med, innerVertical: grid,
    });
    styleRangeRow(ws, rIdx, 3, 4, {
      fillArgb: R?.isSection ? BANNER_BG : R?.tone === 'amber' ? WARN_BG : WHITE_BG,
      bottom: grid, left: med, right: med, innerVertical: grid,
    });

    if (L) {
      const c1 = ws.getCell(rIdx, 1);
      c1.value = L.subLabel ? `${L.label} (${L.subLabel})` : L.label;
      c1.font = { name: 'Segoe UI', size: L.isSection ? 8.5 : 9.5, bold: Boolean(L.isSection || L.isBold), color: { argb: toneColor(L.tone) } };
      c1.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      const c2 = ws.getCell(rIdx, 2);
      if (L.amount !== null && !L.isSection) {
        c2.value = Number(L.amount);
        c2.numFmt = '#,##0.00';
        c2.font = { name: 'Consolas', size: 9.5, bold: Boolean(L.isBold), color: { argb: toneColor(L.tone) } };
      } else {
        c2.value = '';
      }
      c2.alignment = { horizontal: 'right', vertical: 'middle' };
    }

    if (R) {
      const c3 = ws.getCell(rIdx, 3);
      c3.value = R.subLabel ? `${R.label} (${R.subLabel})` : R.label;
      c3.font = { name: 'Segoe UI', size: R.isSection ? 8.5 : 9.5, bold: Boolean(R.isSection || R.isBold), color: { argb: toneColor(R.tone) } };
      c3.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      const c4 = ws.getCell(rIdx, 4);
      if (R.amount !== null && !R.isSection) {
        c4.value = Number(R.amount);
        c4.numFmt = '#,##0.00';
        c4.font = { name: 'Consolas', size: 9.5, bold: Boolean(R.isBold), color: { argb: toneColor(R.tone) } };
      } else {
        c4.value = '';
      }
      c4.alignment = { horizontal: 'right', vertical: 'middle' };
    }
    rIdx++;
  }

  ws.getRow(rIdx).height = 24;
  styleRangeRow(ws, rIdx, 1, 2, { fillArgb: THEAD_BG, top: med, bottom: thin, left: med, right: med, innerVertical: grid });
  styleRangeRow(ws, rIdx, 3, 4, { fillArgb: THEAD_BG, top: med, bottom: thin, left: med, right: med, innerVertical: grid });

  const tl = ws.getCell(rIdx, 1);
  tl.value = leftTotalLabel;
  tl.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  tl.alignment = { horizontal: 'left', vertical: 'middle' };

  const tvL = ws.getCell(rIdx, 2);
  tvL.value = Number(leftTotalVal || 0);
  tvL.numFmt = '₹#,##0.00';
  tvL.font = { name: 'Consolas', size: 10, bold: true, color: { argb: INK } };
  tvL.alignment = { horizontal: 'right', vertical: 'middle' };
  tvL.border = { ...(tvL.border || {}), bottom: dbl };

  const tr = ws.getCell(rIdx, 3);
  tr.value = rightTotalLabel;
  tr.font = { name: 'Georgia', size: 9.5, bold: true, italic: true, color: { argb: INK } };
  tr.alignment = { horizontal: 'left', vertical: 'middle' };

  const tvR = ws.getCell(rIdx, 4);
  tvR.value = Number(rightTotalVal || 0);
  tvR.numFmt = '₹#,##0.00';
  tvR.font = { name: 'Consolas', size: 10, bold: true, color: { argb: INK } };
  tvR.alignment = { horizontal: 'right', vertical: 'middle' };
  tvR.border = { ...(tvR.border || {}), bottom: dbl };
  rIdx++;

  ws.getRow(rIdx).height = 20;
  ws.mergeCells(rIdx, 1, rIdx, totalCols);
  const st = ws.getCell(rIdx, 1);
  st.value = statusText;
  st.font = { name: 'Segoe UI', size: 8.5, bold: true, color: { argb: isOk ? MATCH_FG : WARN_FG } };
  st.alignment = { horizontal: 'center', vertical: 'middle' };
  styleRangeRow(ws, rIdx, 1, totalCols, { fillArgb: isOk ? MATCH_BG : WARN_BG, top: thin, bottom: thin, left: med, right: med });
  rIdx++;

  appendExcelSignatureAndFooter(ws, rIdx, totalCols, schoolName, signs);
}

/**
 * RECEIPTS & PAYMENTS ACCOUNT — Annual / Quarterly Audit Export
 */
export function exportReceiptsPayments(
  data: any,
  format: 'excel' | 'csv' = 'excel',
  schoolNameArg?: string
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const fname = `Receipts_Payments_${data.fromDate}_to_${data.toDate}`;

  const leftRows: DualStatementRow[] = [
    { label: 'OPENING BALANCES', amount: null, isSection: true },
    { label: 'Cash in Hand', amount: Number(data.openingCash || 0), isBold: true, tone: 'blue' },
    { label: 'Bank Balance (Total)', amount: Number(data.openingBank || 0), isBold: true, tone: 'blue' },
    { label: 'RECEIPTS DURING PERIOD', amount: null, isSection: true },
    ...(data.receipts || []).map((r: any) => ({
      label: r.name,
      subLabel: r.code,
      amount: Number(r.amount || 0),
      tone: 'green' as const,
    })),
  ];

  const rightRows: DualStatementRow[] = [
    { label: 'PAYMENTS DURING PERIOD', amount: null, isSection: true },
    ...(data.payments || []).map((p: any) => ({
      label: p.name,
      subLabel: p.code,
      amount: Number(p.amount || 0),
      tone: 'red' as const,
    })),
    { label: 'CLOSING BALANCES', amount: null, isSection: true },
    { label: 'Cash in Hand', amount: Number(data.closingCash || 0), isBold: true, tone: 'blue' },
    { label: 'Bank Balance (Total)', amount: Number(data.closingBank || 0), isBold: true, tone: 'blue' },
  ];

  if (format === 'csv') {
    const rows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      ['RECEIPTS & PAYMENTS ACCOUNT'],
      [`PERIOD: ${data.fromDate} TO ${data.toDate}`],
      ['RECEIPTS', 'AMOUNT (₹)', '|', 'PAYMENTS', 'AMOUNT (₹)'],
    ];
    const maxLen = Math.max(leftRows.length, rightRows.length, 1);
    for (let i = 0; i < maxLen; i++) {
      const L = leftRows[i];
      const R = rightRows[i];
      rows.push([
        L ? L.label : '',
        L && L.amount !== null ? L.amount : '',
        '|',
        R ? R.label : '',
        R && R.amount !== null ? R.amount : '',
      ]);
    }
    rows.push(['TOTAL', data.grandTotalReceipts, '|', 'TOTAL', data.grandTotalPayments]);
    downloadCsvFile(rows, fname);
    return;
  }

  const wb = new ExcelJS.Workbook();
  writeDualStatementWorksheet(
    wb,
    'Receipts & Payments',
    schoolName,
    'RECEIPTS & PAYMENTS ACCOUNT',
    `PERIOD: ${formatDateNumeric(data.fromDate)} TO ${formatDateNumeric(data.toDate)}`,
    'RECEIPTS (DR)',
    'PAYMENTS (CR)',
    leftRows,
    rightRows,
    'GRAND TOTAL RECEIPTS:',
    Number(data.grandTotalReceipts || 0),
    'GRAND TOTAL PAYMENTS:',
    Number(data.grandTotalPayments || 0),
    data.isBalanced ? '● RECEIPTS & PAYMENTS ACCOUNT IS MATCHED' : '▲ CHECK DIFFERENCE IN BALANCES',
    Boolean(data.isBalanced),
    signs
  );
  triggerExcelDownload(wb, fname).catch(err => console.error('Excel export error:', err));
}

/**
 * FINAL ACCOUNTS — Both Income & Expenditure A/c and Balance Sheet in One Styled Workbook
 */
export function exportFinalAccounts(
  data: any,
  format: 'excel' | 'csv' = 'excel',
  activeTab: 'ie' | 'bs' = 'ie',
  schoolNameArg?: string
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameArg);
  const ie = data.incomeExpenditure;
  const bs = data.balanceSheet;

  const ieLeft: DualStatementRow[] = (ie.expenses || []).map((x: any) => ({
    label: x.name,
    subLabel: x.code,
    amount: Number(x.amount || 0),
    tone: 'red' as const,
  }));
  const ieRight: DualStatementRow[] = (ie.incomes || []).map((x: any) => ({
    label: x.name,
    subLabel: x.code,
    amount: Number(x.amount || 0),
    tone: 'green' as const,
  }));
  if (ie.surplus > 0.005) {
    ieLeft.push({
      label: 'Excess of Income over Expenditure (Surplus)',
      amount: Number(ie.surplus),
      isBold: true,
      tone: 'green',
    });
  } else if (ie.surplus < -0.005) {
    ieRight.push({
      label: 'Excess of Expenditure over Income (Deficit)',
      amount: Math.abs(Number(ie.surplus)),
      isBold: true,
      tone: 'red',
    });
  }

  const bsLeft: DualStatementRow[] = (bs.liabilities || []).map((x: any) => ({
    label: x.name,
    subLabel: x.group_name,
    amount: Number(x.amount || 0),
    isBold: x.id < 0,
    tone: x.id === -201 ? 'amber' : x.id === -101 ? 'green' : 'ink',
  }));
  const bsRight: DualStatementRow[] = (bs.assets || []).map((x: any) => ({
    label: x.name,
    subLabel: x.group_name,
    amount: Number(x.amount || 0),
    isBold: x.id < 0,
    tone: x.id === -202 ? 'amber' : x.id === -102 ? 'red' : 'blue',
  }));

  if (format === 'csv') {
    const isIE = activeTab === 'ie';
    const L = isIE ? ieLeft : bsLeft;
    const R = isIE ? ieRight : bsRight;
    const rows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      [isIE ? 'INCOME & EXPENDITURE ACCOUNT' : 'BALANCE SHEET'],
      [isIE ? `FOR THE PERIOD ${data.fromDate} TO ${data.toDate}` : `AS ON ${data.toDate}`],
      [isIE ? 'EXPENDITURE' : 'LIABILITIES & CAPITAL', 'AMOUNT (₹)', '|', isIE ? 'INCOME' : 'ASSETS', 'AMOUNT (₹)'],
    ];
    const maxLen = Math.max(L.length, R.length, 1);
    for (let i = 0; i < maxLen; i++) {
      rows.push([
        L[i] ? L[i].label : '',
        L[i] && L[i].amount !== null ? L[i].amount! : '',
        '|',
        R[i] ? R[i].label : '',
        R[i] && R[i].amount !== null ? R[i].amount! : '',
      ]);
    }
    const totL = isIE ? ie.grandTotal : bs.totalLiabilities;
    const totR = isIE ? ie.grandTotal : bs.totalAssets;
    rows.push(['TOTAL', totL, '|', 'TOTAL', totR]);
    downloadCsvFile(rows, isIE ? `Income_Expenditure_${data.toDate}` : `Balance_Sheet_${data.toDate}`);
    return;
  }

  const wb = new ExcelJS.Workbook();
  writeDualStatementWorksheet(
    wb,
    'Income & Expenditure',
    schoolName,
    'INCOME & EXPENDITURE ACCOUNT',
    `FOR THE PERIOD: ${formatDateNumeric(data.fromDate)} TO ${formatDateNumeric(data.toDate)}`,
    'EXPENDITURE (DR)',
    'INCOME (CR)',
    ieLeft,
    ieRight,
    'TOTAL EXPENDITURE:',
    Number(ie.grandTotal || 0),
    'TOTAL INCOME:',
    Number(ie.grandTotal || 0),
    ie.surplus >= 0
      ? `● NET SURPLUS: ₹${Number(ie.surplus || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
      : `▲ NET DEFICIT: ₹${Math.abs(Number(ie.surplus || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    ie.surplus >= 0,
    signs
  );

  writeDualStatementWorksheet(
    wb,
    'Balance Sheet',
    schoolName,
    'BALANCE SHEET',
    `AS ON: ${formatDateNumeric(data.toDate)}`,
    'CAPITAL & LIABILITIES',
    'ASSETS',
    bsLeft,
    bsRight,
    'TOTAL LIABILITIES:',
    Number(bs.totalLiabilities || 0),
    'TOTAL ASSETS:',
    Number(bs.totalAssets || 0),
    bs.isBalanced ? '● BALANCE SHEET IS MATCHED' : '▲ CHECK OPENING BALANCE DIFFERENCE',
    Boolean(bs.isBalanced),
    signs
  );

  triggerExcelDownload(wb, `Final_Accounts_${data.fromDate}_to_${data.toDate}`).catch(err =>
    console.error('Excel export error:', err)
  );
}

export function exportDailyIncomeExpenses(
  report: {
    date: string;
    openingCashBalance: number;
    totalCashIncome: number;
    totalCashExpense: number;
    closingCashInHand: number;
    incomeItems: Array<{ voucher_no: string; head_name: string; narration?: string; amount: number; mode?: string }>;
    expenseItems: Array<{ voucher_no: string; head_name: string; narration?: string; amount: number; mode?: string }>;
  },
  format: 'excel' | 'csv',
  schoolNameOverride?: string
) {
  const { schoolName, signs } = getEffectiveSchoolAndSigns(schoolNameOverride);
  const effectiveSigns: PrintSignatureOptions = {
    ...signs,
    includePreparedBy: true,
    includeAccountant: true,
    includePrincipal: true,
  };
  const ddmmyyyy = formatDateDDMMYYYY(report.date);
  const dayName = getDayName(report.date);
  const fileBase = `Daily_Income_Expenses_${report.date}`;

  const leftRows: Array<{ vch: string; particulars: string; amount: number }> = [
    {
      vch: '-',
      particulars: 'Opening Balance (Last Day Closing Balance)',
      amount: report.openingCashBalance,
    },
    ...report.incomeItems.map(it => ({
      vch: it.voucher_no,
      particulars: it.narration ? `${it.head_name} (${it.narration})` : it.head_name,
      amount: it.amount,
    })),
  ];

  const rightRows: Array<{ vch: string; particulars: string; amount: number }> = [
    ...report.expenseItems.map(it => ({
      vch: it.voucher_no,
      particulars: it.narration ? `${it.head_name} (${it.narration})` : it.head_name,
      amount: it.amount,
    })),
    {
      vch: '-',
      particulars: 'Closing Cash in Hand (Balance c/d)',
      amount: report.closingCashInHand,
    },
  ];

  if (format === 'csv') {
    const csvRows: (string | number)[][] = [
      [schoolName.toUpperCase()],
      ['DAILY INCOME & EXPENSES REGISTER'],
      [`DATE: ${ddmmyyyy}`, `DAY: ${dayName}`, `OPENING BALANCE: ${report.openingCashBalance.toFixed(2)}`, `CASH IN HAND: ${report.closingCashInHand.toFixed(2)}`],
      ['INCOME / RECEIPTS', 'AMOUNT (₹)', '|', 'EXPENSES / PAYMENTS', 'AMOUNT (₹)'],
    ];
    const maxLen = Math.max(leftRows.length, rightRows.length, 1);
    for (let i = 0; i < maxLen; i++) {
      csvRows.push([
        leftRows[i]?.particulars ?? '',
        leftRows[i] ? leftRows[i].amount.toFixed(2) : '',
        '|',
        rightRows[i]?.particulars ?? '',
        rightRows[i] ? rightRows[i].amount.toFixed(2) : '',
      ]);
    }
    csvRows.push([
      'TODAY TOTAL INCOME',
      report.totalCashIncome.toFixed(2),
      '|',
      'TODAY TOTAL EXPENSES',
      report.totalCashExpense.toFixed(2),
    ]);
    csvRows.push(['OPENING BALANCE (LAST DAY CLOSING)', report.openingCashBalance.toFixed(2), '|', 'DAILY CASH IN HAND', report.closingCashInHand.toFixed(2)]);
    downloadCsvFile(csvRows, fileBase);
    return;
  }

  const wb = new ExcelJS.Workbook();
  const ws = createRegisterWorksheet(wb, 'Daily Income & Expenses', [44, 18, 44, 18]);
  const thinGrid: ExcelJS.Border = { style: 'thin', color: { argb: GRID_LINE } };
  const mediumFrame: ExcelJS.Border = { style: 'medium', color: { argb: INK } };

  ws.mergeCells(1, 1, 1, 4);
  ws.getCell(1, 1).value = schoolName.toUpperCase();
  ws.getCell(1, 1).font = { name: 'Segoe UI', size: 11, bold: true, color: { argb: INK } };
  ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 22;
  styleRangeRow(ws, 1, 1, 4, { fillArgb: PAPER_BG, top: mediumFrame, left: mediumFrame, right: mediumFrame });

  ws.mergeCells(2, 1, 2, 4);
  ws.getCell(2, 1).value = 'DAILY INCOME & EXPENSES REGISTER (CASH IN HAND STATEMENT)';
  ws.getCell(2, 1).font = { name: 'Georgia', size: 14, bold: true, color: { argb: INK } };
  ws.getCell(2, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(2).height = 26;
  styleRangeRow(ws, 2, 1, 4, { fillArgb: PAPER_BG, left: mediumFrame, right: mediumFrame });

  ws.mergeCells(3, 1, 3, 4);
  ws.getCell(3, 1).value = `DATE: ${ddmmyyyy}   |   DAY: ${dayName.toUpperCase()}   |   OPENING BALANCE: ₹${report.openingCashBalance.toFixed(2)}   |   CASH IN HAND: ₹${report.closingCashInHand.toFixed(2)}`;
  ws.getCell(3, 1).font = { name: 'Consolas', size: 9.5, bold: true, color: { argb: BLUE_FG } };
  ws.getCell(3, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(3).height = 22;
  styleRangeRow(ws, 3, 1, 4, { fillArgb: PAPER_BG, bottom: mediumFrame, left: mediumFrame, right: mediumFrame });

  ws.mergeCells(4, 1, 4, 2);
  ws.getCell(4, 1).value = 'DAILY INCOME / RECEIPTS (CR/IN)';
  ws.getCell(4, 1).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: INK } };
  ws.getCell(4, 1).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.mergeCells(4, 3, 4, 4);
  ws.getCell(4, 3).value = 'DAILY EXPENSES / PAYMENTS (DR/OUT)';
  ws.getCell(4, 3).font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: INK } };
  ws.getCell(4, 3).alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 22;
  styleRangeRow(ws, 4, 1, 2, { fillArgb: BANNER_BG, bottom: mediumFrame, left: mediumFrame, right: mediumFrame });
  styleRangeRow(ws, 4, 3, 4, { fillArgb: BANNER_BG, bottom: mediumFrame, left: mediumFrame, right: mediumFrame });

  const headers = ['INCOME PARTICULARS', 'AMOUNT (₹)', 'EXPENSE PARTICULARS', 'AMOUNT (₹)'];
  headers.forEach((h, i) => {
    const c = ws.getCell(5, i + 1);
    c.value = h;
    c.font = { name: 'Segoe UI', size: 9, bold: true, color: { argb: INK } };
    c.alignment = { horizontal: i === 1 || i === 3 ? 'right' : 'left', vertical: 'middle' };
  });
  ws.getRow(5).height = 22;
  styleRangeRow(ws, 5, 1, 2, { fillArgb: THEAD_BG, bottom: mediumFrame, left: mediumFrame, right: mediumFrame, innerVertical: thinGrid });
  styleRangeRow(ws, 5, 3, 4, { fillArgb: THEAD_BG, bottom: mediumFrame, left: mediumFrame, right: mediumFrame, innerVertical: thinGrid });

  let r = 6;
  const maxLen = Math.max(leftRows.length, rightRows.length, 1);
  for (let i = 0; i < maxLen; i++) {
    const L = leftRows[i];
    const R = rightRows[i];
    if (L) {
      ws.getCell(r, 1).value = L.particulars;
      ws.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(r, 2).value = L.amount;
      ws.getCell(r, 2).numFmt = '#,##0.00';
      ws.getCell(r, 2).font = { name: 'Consolas', size: 10, bold: true, color: { argb: L.vch === '-' ? BLUE_FG : GREEN_FG } };
      ws.getCell(r, 2).alignment = { horizontal: 'right', vertical: 'middle' };
    }
    if (R) {
      ws.getCell(r, 3).value = R.particulars;
      ws.getCell(r, 3).alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      ws.getCell(r, 4).value = R.amount;
      ws.getCell(r, 4).numFmt = '#,##0.00';
      ws.getCell(r, 4).font = { name: 'Consolas', size: 10, bold: true, color: { argb: R.vch === '-' ? BLUE_FG : RED_FG } };
      ws.getCell(r, 4).alignment = { horizontal: 'right', vertical: 'middle' };
    }
    ws.getRow(r).height = estimateRowHeight([L?.particulars, R?.particulars], 42, 22);
    styleRangeRow(ws, r, 1, 2, { fillArgb: WHITE_BG, bottom: thinGrid, left: mediumFrame, right: mediumFrame, innerVertical: thinGrid });
    styleRangeRow(ws, r, 3, 4, { fillArgb: WHITE_BG, bottom: thinGrid, left: mediumFrame, right: mediumFrame, innerVertical: thinGrid });
    r++;
  }

  // Summary Totals Row
  ws.getCell(r, 1).value = 'TODAY TOTAL INCOME (EXCL. OPENING):';
  ws.getCell(r, 1).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  ws.getCell(r, 2).value = report.totalCashIncome;
  ws.getCell(r, 2).numFmt = '₹#,##0.00';
  ws.getCell(r, 2).font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: GREEN_FG } };
  ws.getCell(r, 2).alignment = { horizontal: 'right', vertical: 'middle' };

  ws.getCell(r, 3).value = 'TODAY TOTAL EXPENSES:';
  ws.getCell(r, 3).font = { name: 'Segoe UI', size: 9.5, bold: true, color: { argb: INK } };
  ws.getCell(r, 4).value = report.totalCashExpense;
  ws.getCell(r, 4).numFmt = '₹#,##0.00';
  ws.getCell(r, 4).font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: RED_FG } };
  ws.getCell(r, 4).alignment = { horizontal: 'right', vertical: 'middle' };
  ws.getRow(r).height = 24;
  styleRangeRow(ws, r, 1, 4, { fillArgb: BANNER_BG, top: mediumFrame, bottom: mediumFrame, left: mediumFrame, right: mediumFrame });
  r++;

  // Closing Cash in Hand Bar
  ws.mergeCells(r, 1, r, 2);
  ws.getCell(r, 1).value = `OPENING BALANCE (LAST DAY CLOSING): ₹${report.openingCashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  ws.getCell(r, 1).font = { name: 'Consolas', size: 10, bold: true, color: { argb: BLUE_FG } };
  ws.mergeCells(r, 3, r, 4);
  ws.getCell(r, 3).value = `DAILY CASH IN HAND (CLOSING BALANCE): ₹${report.closingCashInHand.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  ws.getCell(r, 3).font = { name: 'Consolas', size: 10.5, bold: true, color: { argb: report.closingCashInHand >= 0 ? MATCH_FG : RED_FG } };
  ws.getCell(r, 3).alignment = { horizontal: 'right', vertical: 'middle' };
  ws.getRow(r).height = 26;
  styleRangeRow(ws, r, 1, 4, { fillArgb: report.closingCashInHand >= 0 ? MATCH_BG : RED_BG, bottom: mediumFrame, left: mediumFrame, right: mediumFrame });
  r++;

  appendExcelSignatureAndFooter(ws, r, 4, schoolName, effectiveSigns, report.date);
  triggerExcelDownload(wb, fileBase).catch(err => console.error('Excel export error:', err));
}

