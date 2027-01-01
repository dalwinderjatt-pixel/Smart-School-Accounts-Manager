const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];

const TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

function convertBelowThousand(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  if (n < 100) {
    return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  }
  const rem = n % 100;
  return ONES[Math.floor(n / 100)] + ' Hundred' + (rem ? ' ' + convertBelowThousand(rem) : '');
}

/**
 * Converts a numeric rupee amount into Indian numbering system words
 * (e.g. 125500.5 -> "Rupees One Lakh Twenty Five Thousand Five Hundred and Fifty Paise Only").
 */
export function numberToWordsINR(amount: number): string {
  const safe = Math.abs(Number(amount) || 0);
  const rupees = Math.floor(safe);
  const paise = Math.round((safe - rupees) * 100);

  if (rupees === 0 && paise === 0) {
    return 'Rupees Zero Only';
  }

  const parts: string[] = [];
  let rem = rupees;

  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  if (crore > 0) parts.push(`${convertBelowThousand(crore)} Crore`);

  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  if (lakh > 0) parts.push(`${convertBelowThousand(lakh)} Lakh`);

  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) parts.push(`${convertBelowThousand(thousand)} Thousand`);

  if (rem > 0) parts.push(convertBelowThousand(rem));

  let result = '';
  if (parts.length > 0) {
    result = `Rupees ${parts.join(' ')}`;
  }
  if (paise > 0) {
    result += `${result ? ' and ' : 'Rupees '}${convertBelowThousand(paise)} Paise`;
  }
  return `${result} Only`;
}
