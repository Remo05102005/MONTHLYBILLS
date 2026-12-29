import { format, isValid } from 'date-fns';

/** Newest first. Records without a usable date come last instead of breaking the list. */
export const sortNewestFirst = (transactions) => {
  const time = (t) => new Date(t.date).getTime() || 0;
  return [...transactions].sort((a, b) => time(b) - time(a));
};

/** Every word has to be somewhere in the category, subcategory, note or amount. */
export const searchTransactions = (transactions, query) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return transactions;
  return transactions.filter((t) => {
    const text = [t.category, t.subCategory, t.description, t.amount].filter((v) => v != null).join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
};

const cell = (value) => {
  let text = value == null ? '' : String(value);
  // A spreadsheet would run a note that starts like a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (transactions) => {
  const rows = transactions.map((t) => {
    const date = new Date(t.date);
    const known = isValid(date);
    return [
      known ? format(date, 'yyyy-MM-dd') : '',
      known ? format(date, 'HH:mm') : '',
      t.type === 'income' ? 'Income' : 'Expense',
      t.category,
      t.subCategory,
      Number(t.amount) || 0,
      t.description,
    ];
  });
  return [['Date', 'Time', 'Type', 'Category', 'Subcategory', 'Amount', 'Note'], ...rows]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');
};

/** Phones get the share sheet (WhatsApp, Drive, mail), computers a download. */
export const saveCsv = async (transactions, fileName) => {
  // The first character tells Excel that the text is UTF-8.
  const file = new File([`\uFEFF${toCsv(transactions)}`], fileName, { type: 'text/csv' });
  const touch = window.matchMedia?.('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Expenses' });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};
