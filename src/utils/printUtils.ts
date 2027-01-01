import { PrintSignatureOptions } from './schoolProfile';

import { formatDateDDMMYYYY, getDayName } from './dateUtils';

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function extractDocumentStyles(): string {
  let styles = '';
  if (typeof document !== 'undefined') {
    document.querySelectorAll('style, link[rel="stylesheet"]').forEach(el => {
      if (el.tagName === 'LINK') {
        const href = (el as HTMLLinkElement).href;
        if (href) {
          // Skip external variable Google Fonts in print output so Skia/Chromium PDF never corrupts italic/bold glyphs
          if (/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(href)) {
            return;
          }
          styles += `<link rel="stylesheet" href="${escapeHtml(href)}">\n`;
          return;
        }
      }
      styles += el.outerHTML + '\n';
    });
  }
  return styles;
}

function buildSignatureBlockHtml(signOptions?: PrintSignatureOptions): string {
  if (!signOptions) return '';
  const hasAny =
    signOptions.includePreparedBy ||
    signOptions.includeAccountant ||
    signOptions.includePrincipal ||
    signOptions.includeManager;
  if (!hasAny) {
    return '';
  }

  const preparedByName = String(signOptions.preparedByName || '').trim();
  const accountantName = String(signOptions.accountantName || '').trim();
  const principalName = String(signOptions.principalName || '').trim();
  const managerName = String(signOptions.managerName || '').trim();

  const items: string[] = [];
  if (signOptions.includePreparedBy) {
    items.push(`
      <div style="flex: 1 1 0; min-width: 110px; max-width: 210px; text-align: center;">
        <div style="height: 26px;"></div>
        <div style="border-top: 1.5px solid #141414; padding-top: 4px; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #141414;">
          Prepared By
        </div>
        ${preparedByName ? `<div style="font-size: 10px; color: #374151; margin-top: 2px; font-weight: 600;">${escapeHtml(preparedByName)}</div>` : `<div style="font-size: 9px; color: #6B7280; margin-top: 2px; font-style: italic;">Name &amp; Sign</div>`}
      </div>
    `);
  }
  if (signOptions.includeAccountant) {
    items.push(`
      <div style="flex: 1 1 0; min-width: 110px; max-width: 210px; text-align: center;">
        <div style="height: 26px;"></div>
        <div style="border-top: 1.5px solid #141414; padding-top: 4px; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #141414;">
          Accountant Signature
        </div>
        ${accountantName ? `<div style="font-size: 10px; color: #374151; margin-top: 2px; font-weight: 600;">${escapeHtml(accountantName)}</div>` : ''}
      </div>
    `);
  }
  if (signOptions.includePrincipal) {
    items.push(`
      <div style="flex: 1 1 0; min-width: 110px; max-width: 210px; text-align: center;">
        <div style="height: 26px;"></div>
        <div style="border-top: 1.5px solid #141414; padding-top: 4px; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #141414;">
          Principal Signature
        </div>
        ${principalName ? `<div style="font-size: 10px; color: #374151; margin-top: 2px; font-weight: 600;">${escapeHtml(principalName)}</div>` : ''}
      </div>
    `);
  }
  if (signOptions.includeManager) {
    items.push(`
      <div style="flex: 1 1 0; min-width: 110px; max-width: 210px; text-align: center;">
        <div style="height: 26px;"></div>
        <div style="border-top: 1.5px solid #141414; padding-top: 4px; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #141414;">
          Manager Signature
        </div>
        ${managerName ? `<div style="font-size: 10px; color: #374151; margin-top: 2px; font-weight: 600;">${escapeHtml(managerName)}</div>` : ''}
      </div>
    `);
  }

  return `
    <div class="print-signatures-block" style="display: flex; flex-wrap: nowrap; justify-content: ${items.length === 1 ? 'flex-end' : 'space-between'}; align-items: flex-end; gap: 16px; padding: 8px 20px 10px 20px; border-top: 1px dashed rgba(20,20,20,0.35); background: #ffffff; page-break-inside: avoid;">
      ${items.join('')}
    </div>
  `;
}

export interface PrintLayoutOptions {
  autoPrint?: boolean;
  hideToolbar?: boolean;
  schoolName?: string;
  signatures?: PrintSignatureOptions;
  orientation?: 'landscape' | 'portrait';
  compact?: boolean;
  includeDevCredit?: boolean;
  reportDate?: string;
}

export function buildFullPrintableHtml(
  elementId: string,
  title: string = 'SmartSchool Accounts Manager',
  options?: PrintLayoutOptions
): string {
  const element = typeof document !== 'undefined' ? document.getElementById(elementId) : null;
  let htmlContent = element ? element.innerHTML : '<div style="padding: 20px;">No register data found.</div>';

  if (typeof document !== 'undefined') {
    const temp = document.createElement('div');
    temp.innerHTML = htmlContent;
    temp.querySelectorAll('.print-footer-credit, .print-signatures-block').forEach(el => el.remove());
    if (options?.schoolName) {
      temp.querySelectorAll('[data-school-name-header]').forEach(el => {
        el.textContent = options.schoolName || '';
      });
    }
    htmlContent = temp.innerHTML;
  }

  const existingStyles = extractDocumentStyles();
  const baseHref = typeof window !== 'undefined' && window.location?.origin ? `${window.location.origin}/` : '';
  const autoPrint = options?.autoPrint !== false;
  const hideToolbar = options?.hideToolbar === true;
  const orientation = options?.orientation === 'portrait' ? 'portrait' : 'landscape';
  const compact = options?.compact === true;
  const showDevCredit = (options?.includeDevCredit ?? options?.signatures?.includeDevCredit) === true;
  const signatureBlockHtml = buildSignatureBlockHtml(options?.signatures);
  const schoolLabel = escapeHtml(options?.schoolName || 'SmartSchool Accounts Manager');
  const printDateTarget = options?.reportDate || new Date();
  const printDateFormatted = escapeHtml(formatDateDDMMYYYY(printDateTarget));
  const printDayName = escapeHtml(getDayName(printDateTarget));

  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  ${baseHref ? `<base href="${escapeHtml(baseHref)}">` : ''}
  <title>${escapeHtml(title)}</title>
  ${existingStyles}
  <style>
    @page {
      size: A4 ${orientation};
      margin: ${compact ? '5mm' : '7mm'};
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: ${hideToolbar ? '8px' : '12px'};
      background: #ffffff;
      color: #141414;
      height: auto !important;
      overflow: visible !important;
      font-family: "Segoe UI", Arial, Helvetica, "Noto Sans", sans-serif !important;
      font-synthesis: none !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    /* Prevent variable/italic font subsetting artifacts across ALL printouts in the entire app */
    .register-frame,
    .register-frame * {
      font-family: "Segoe UI", Arial, Helvetica, "Noto Sans", sans-serif !important;
      font-style: normal !important;
      font-synthesis: weight !important;
      font-variant-numeric: normal !important;
      font-feature-settings: normal !important;
    }
    .register-frame .font-serif {
      font-family: Georgia, "Times New Roman", serif !important;
    }
    .register-frame .font-mono {
      font-family: "Segoe UI", Roboto, Arial, Helvetica, "Noto Sans", sans-serif !important;
      font-variant-numeric: tabular-nums !important;
      font-weight: 700 !important;
      letter-spacing: 0.015em;
    }
    .register-frame td.text-right,
    .register-frame .tabular-nums,
    .register-frame .daily-kpi-strip > div > div:nth-child(2) {
      font-family: "Segoe UI", Roboto, Arial, Helvetica, "Noto Sans", sans-serif !important;
      font-variant-numeric: tabular-nums !important;
      font-weight: 800 !important;
      letter-spacing: 0.02em;
      -webkit-text-stroke: 0.25px currentColor;
    }

    .print-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 16px;
      background: #EAE9E4;
      border: 1px solid #141414;
      margin-bottom: 16px;
      gap: 12px;
    }
    .print-toolbar-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .print-toolbar button {
      background: #141414;
      color: #ffffff;
      border: 1px solid #141414;
      padding: 8px 18px;
      font-size: 12px;
      font-weight: bold;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      cursor: pointer;
    }
    .print-toolbar button.secondary {
      background: #ffffff;
      color: #141414;
    }
    .print-toolbar span {
      font-size: 12px;
      color: #333333;
    }

    @media print {
      .print-toolbar, .no-print {
        display: none !important;
      }
      body {
        padding: 0 !important;
      }
    }

    .register-frame {
      border: 2px solid #141414;
      background: #ffffff;
      width: 100% !important;
      max-width: 100% !important;
      display: block !important;
    }

    /* Reset ALL hardcoded min-w-[...px] wrappers so nothing ever clips off A4 Portrait or Landscape */
    .register-frame div,
    .register-frame table,
    #print-area div,
    #print-area table {
      min-width: 0 !important;
      max-width: 100% !important;
    }

    /* CRITICAL: Chromium/Electron cannot paginate flex-col containers across pages; convert wrappers to block */
    .register-frame .flex-col,
    .register-frame .flex-1,
    #print-area,
    .print-area {
      display: block !important;
      width: 100% !important;
      height: auto !important;
      min-height: 0 !important;
      max-height: none !important;
      overflow: visible !important;
    }

    /* Dual-column grid MUST have higher specificity than .register-frame .flex-col so Receipts & Payments stay side-by-side */
    .register-frame .grid-cols-2,
    #print-area .grid-cols-2,
    .print-area .grid-cols-2 {
      display: table !important;
      table-layout: fixed !important;
      width: 100% !important;
      min-width: 0 !important;
      border-collapse: collapse !important;
    }

    .register-frame .grid-cols-2 > div,
    #print-area .grid-cols-2 > div,
    .print-area .grid-cols-2 > div {
      display: table-cell !important;
      width: 50% !important;
      vertical-align: top !important;
      box-sizing: border-box !important;
    }

    .register-frame .divide-x-2 > div:first-child,
    .register-frame .grid-cols-2 > div:first-child {
      border-right: 2px solid #141414 !important;
    }

    /* Compact Daily Income & Expenses A4 layout */
    .register-frame .daily-header-compact {
      padding: 6px 12px !important;
    }
    .register-frame .daily-header-compact h2 {
      font-size: 10px !important;
      margin: 0 !important;
    }
    .register-frame .daily-header-compact h3 {
      font-size: 14px !important;
      margin: 1px 0 0 0 !important;
      line-height: 1.2 !important;
    }
    .register-frame .daily-header-compact > div,
    .register-frame .daily-header-compact > p {
      font-size: 10px !important;
      margin-top: 2px !important;
    }

    .register-frame .daily-kpi-strip {
      display: table !important;
      table-layout: fixed !important;
      width: 100% !important;
      border-collapse: collapse !important;
    }
    .register-frame .daily-kpi-strip > div {
      display: table-cell !important;
      width: 25% !important;
      padding: 5px 8px !important;
      vertical-align: top !important;
      border-top: none !important;
      border-right: 1px solid #141414 !important;
    }
    .register-frame .daily-kpi-strip > div:last-child {
      border-right: none !important;
    }
    .register-frame .daily-kpi-strip > div > div:first-child {
      font-size: 8px !important;
      line-height: 1.15 !important;
    }
    .register-frame .daily-kpi-strip > div > div:nth-child(2) {
      font-size: 12px !important;
      margin-top: 2px !important;
    }
    .register-frame .daily-kpi-strip > div > div:nth-child(3) {
      font-size: 8px !important;
      margin-top: 1px !important;
    }

    .register-frame .daily-register-body table th,
    .register-frame .daily-register-body table td {
      padding: 4px 6px !important;
      font-size: 10px !important;
      line-height: 1.25 !important;
    }
    .register-frame .daily-register-body table tr {
      height: auto !important;
    }
    .register-frame .daily-register-body table th:last-child,
    .register-frame .daily-register-body table td:last-child {
      width: 102px !important;
    }

    table {
      width: 100% !important;
      table-layout: fixed !important;
      border-collapse: collapse !important;
      page-break-inside: auto;
    }

    thead {
      display: table-header-group !important;
      position: static !important;
      top: auto !important;
    }

    tbody {
      display: table-row-group !important;
    }

    tr {
      break-inside: avoid !important;
      page-break-inside: avoid !important;
      page-break-after: auto !important;
    }

    th, td {
      border-color: #141414 !important;
      word-break: break-word !important;
    }

    ${compact ? `
    .register-frame .py-6 { padding-top: 6px !important; padding-bottom: 6px !important; }
    .register-frame h2 { font-size: 12px !important; }
    .register-frame h3 { font-size: 13px !important; margin-top: 1px !important; }
    .register-frame tr { height: auto !important; }
    .register-frame th,
    .register-frame td {
      padding: 3px 5px !important;
      font-size: 9.5px !important;
      line-height: 1.2 !important;
    }
    ` : ''}

    .print-signatures-block,
    .print-credit-footer {
      break-inside: avoid !important;
      page-break-inside: avoid !important;
    }

    .overflow-auto,
    .overflow-hidden {
      overflow: visible !important;
      max-height: none !important;
      height: auto !important;
    }

    .no-print {
      display: none !important;
    }
  </style>
</head>
<body>
  ${hideToolbar ? '' : `
  <div class="print-toolbar">
    <div class="print-toolbar-actions">
      <button onclick="window.focus();window.print();">Print Now (प्रिंट करें)</button>
      <button class="secondary" onclick="window.close()">Close (बंद करें)</button>
    </div>
    <span>Landscape Register Format (<b>Receipts Left</b> | <b>Payments Right</b>)</span>
  </div>`}

  <div class="register-frame">
    ${htmlContent}
    ${signatureBlockHtml}
    <div class="print-credit-footer" style="border-top: 2px solid #141414; padding: 6px 14px; background: #FAF9F5; display: flex; justify-content: space-between; align-items: center; font-size: 11px; gap: 10px; flex-wrap: wrap;">
      <span style="font-family: monospace; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #374151;">Verified Official Register &bull; ${schoolLabel} &bull; Date: ${printDateFormatted} (${printDayName})</span>
      ${showDevCredit ? `<div style="text-align: right;">
        <span style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #555;">Designed and Developed by : </span>
        <span style="font-family: serif; font-weight: bold; font-size: 11px; color: #141414;">Mr. Dalwinder Singh</span>
      </div>` : ''}
    </div>
  </div>

  ${autoPrint ? `
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 450);
    };
  </script>` : ''}
</body>
</html>`;
}

export function openPrintWindow(
  elementId: string,
  title: string = 'SmartSchool Accounts Manager',
  options?: PrintLayoutOptions
): boolean {
  const fullHtml = buildFullPrintableHtml(elementId, title, {
    autoPrint: true,
    hideToolbar: false,
    schoolName: options?.schoolName,
    signatures: options?.signatures,
    orientation: options?.orientation,
    compact: options?.compact,
    includeDevCredit: options?.includeDevCredit,
    reportDate: options?.reportDate,
  });

  try {
    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    return true;
  } catch (e) {
    console.warn('Blob print tab failed:', e);
    return false;
  }
}

export function downloadPrintableHtml(
  elementId: string,
  title: string = 'SmartSchool Accounts Manager',
  fileName: string = 'register-report',
  options?: PrintLayoutOptions
) {
  const fullHtml = buildFullPrintableHtml(elementId, title, {
    autoPrint: false,
    hideToolbar: false,
    schoolName: options?.schoolName,
    signatures: options?.signatures,
    orientation: options?.orientation,
    compact: options?.compact,
    includeDevCredit: options?.includeDevCredit,
    reportDate: options?.reportDate,
  });
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
