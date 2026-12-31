import { format, isValid, parseISO } from 'date-fns';
import { isExpense, isIncome, isNote, rupees } from './monthReport';
import { GREY, INK, MUTED, NIGHT_LINE, WHITE, newPaper } from './reportPaper';

// Load this file with import(), because the PDF library is large.

// 'yyyy-MM-dd' as a day here, and not as midnight in London.
const toDay = (date) => (typeof date === 'string' ? parseISO(date) : date);

const noteOf = (t) => {
  const date = new Date(t.date);
  return [isValid(date) && format(date, 'h:mm a'), t.description].filter(Boolean).join(', ');
};

/** The PDF of one day of Home's list, ready for the preview: { doc, fileName, title, text }. */
export default function dayPdf(day) {
  const date = day.date && toDay(day.date);
  const name = date ? format(date, 'd MMMM yyyy') : 'Unknown date';
  const earned = Number(day.dayIncome) || 0;
  const spent = Number(day.dayExpense) || 0;
  const paper = newPaper(name);
  const { W, M, R, block, put, line, heading, entryRows } = paper;

  block(0, 0, W, 54, INK);
  put(name, M, 14, { size: 15, bold: true, color: WHITE, width: 90 });
  put(date ? format(date, 'EEEE') : '', R, 14, { size: 9.5, color: MUTED, align: 'right', width: 34 });
  line(19, NIGHT_LINE);
  put('Spent', M, 27.5, { size: 10, color: MUTED });
  put(rupees(spent), M, 38.5, { size: 28, bold: true, color: WHITE });
  if (earned) put(`Earned ${rupees(earned)}`, M, 46.5, { size: 11, bold: true, color: MUTED });
  else put('Nothing earned on this day', M, 46.5, { size: 9.5, color: MUTED });

  const groups = [['Spent', day.transactions.filter(isExpense)], ['Earned', day.transactions.filter(isIncome)], ['Diary', day.transactions.filter(isNote)]];
  paper.y = 57;
  groups.filter(([, entries]) => entries.length).forEach(([title, entries]) => {
    heading(title, 10);
    put(`${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`, R, paper.y - 8, { size: 9, color: GREY, align: 'right' });
    entryRows(entries, { noteOf });
  });

  paper.finish();
  return {
    doc: paper.doc,
    fileName: `day-summary-${date ? format(date, 'yyyy-MM-dd') : 'unknown'}.pdf`,
    title: `Day Summary - ${name}`,
    text: `Daily transaction summary for ${name}`,
  };
}
