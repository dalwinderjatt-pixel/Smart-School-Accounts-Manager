/**
 * Universal Date Formatter for SmartSchool Accounts Manager
 * Formats all application dates in DD/MM/YYYY (ddmmyyyy) format.
 * Designed and Developed by: Mr. Dalwinder Singh
 */

export function formatDateDDMMYYYY(
  dateInput?: string | Date | null,
  separator: '/' | '-' = '/'
): string {
  if (!dateInput) return '-';

  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (!trimmed) return '-';

    // Matches standard ISO date: YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
    const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
      const year = isoMatch[1];
      const month = isoMatch[2].padStart(2, '0');
      const day = isoMatch[3].padStart(2, '0');
      return `${day}${separator}${month}${separator}${year}`;
    }

    // Matches already formatted DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmyMatch) {
      const day = dmyMatch[1].padStart(2, '0');
      const month = dmyMatch[2].padStart(2, '0');
      const year = dmyMatch[3];
      return `${day}${separator}${month}${separator}${year}`;
    }
  }

  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return String(dateInput || '-');

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}${separator}${month}${separator}${year}`;
}

export function formatDateDDMMYYYYDash(dateInput?: string | Date | null): string {
  return formatDateDDMMYYYY(dateInput, '-');
}

export function formatDateTimeDDMMYYYY(dateInput?: string | Date | null): string {
  if (!dateInput) return '-';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return formatDateDDMMYYYY(dateInput);

  const datePart = formatDateDDMMYYYY(d, '/');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  return `${datePart} ${hours}:${minutes}:${seconds}`;
}

export function parseDDMMYYYYToISO(dmyStr: string): string {
  if (!dmyStr) return '';
  const match = dmyStr.trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3];
    return `${year}-${month}-${day}`;
  }
  return dmyStr;
}

const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

export function parseISODateLocal(dateInput?: string | Date | null): Date | null {
  if (!dateInput) return null;
  if (dateInput instanceof Date) {
    return isNaN(dateInput.getTime()) ? null : dateInput;
  }
  const trimmed = String(dateInput).trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10) - 1;
    const d = parseInt(isoMatch[3], 10);
    const dt = new Date(y, m, d);
    return isNaN(dt.getTime()) ? null : dt;
  }
  const d = new Date(trimmed);
  return isNaN(d.getTime()) ? null : d;
}

export function getDayName(dateInput?: string | Date | null, includeHindi = false): string {
  const d = parseISODateLocal(dateInput);
  if (!d) return '';
  const idx = d.getDay();
  const en = WEEKDAYS_EN[idx] || '';
  if (!includeHindi) return en;
  const hi = WEEKDAYS_HI[idx] || '';
  return hi ? `${en} (${hi})` : en;
}

export function shiftISODate(isoDate: string, deltaDays: number): string {
  const d = parseISODateLocal(isoDate) || new Date();
  d.setDate(d.getDate() + deltaDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

