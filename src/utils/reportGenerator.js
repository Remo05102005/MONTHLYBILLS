import { format, getDay, startOfMonth } from 'date-fns';
import {
  amountOf, averageText, comparisonText, diaryOf, diaryText, entriesPerDay, entryName, goneText, isNote, itemText, keyFigures, largestExpenses, lastMonths, monthReport,
  moreOrLess, rupees, shortAmount, spentPerDay, totalsSoFar, usedText,
} from './monthReport';
import { AMBER, FOIL_TEXT, GREEN, GREY, INK, ON_CLOTH, PALE_AMBER, RED, SOFT, WHITE, mix, newPaper } from './reportPaper';

// On the cloth
const CREAM = [237, 190, 88];
const MORE = [255, 212, 138];
const LESS = [189, 235, 208];
const GROOVE = [186, 84, 82];

/**
 * The month as a PDF: one page that says it all, then where the money went, the changes, the days, the largest
 * expenses, the last 12 months, the diary and every income and expense.
 * The page is A5, so that it can be read on a phone without zooming. Each part starts where the one before ends.
 *
 * @param {Array} transactions the entries of `month` and of the 11 months before it
 */
export const generateMonthlyReport = (transactions, month, today = new Date()) => {
  const report = monthReport(transactions, month, today);
  const name = format(month, 'MMMM yyyy');
  const paper = newPaper(name);
  const { doc, M, R, CW, cloth, put, wrap, block, line, room, heading, path, key, entryRows, finish } = paper;

  // ---------- The month ----------
  const used = usedText(report);
  const height = used ? 93 : 82;
  const same = !report.change || Math.abs(report.change) < 1;
  cloth(height);
  put(name, M, 14, { size: 16, bold: 'display', color: FOIL_TEXT, width: 84 });
  put('Monthly report', R, 14, { size: 9.5, color: ON_CLOTH, align: 'right', width: 38 });
  put(report.running ? `Spent until ${format(today, 'd MMMM')}` : 'Spent', M, 27.5, { size: 10, color: ON_CLOTH });
  put(rupees(report.spent), M, 38.5, { size: 32, bold: 'display', color: FOIL_TEXT });
  put(comparisonText(report), M, 46, { size: 11, bold: true, color: same ? ON_CLOTH : report.change > 0 ? MORE : LESS });
  if (report.biggest) put(`Biggest change: ${report.biggest.name}, ${moreOrLess(report.biggest.change)}`, M, 51.5, { size: 9.5, color: ON_CLOTH });
  line(56, GROOVE);
  put('Earned', M, 62.5, { size: 9, color: ON_CLOTH });
  put(report.earned > 0 ? rupees(report.earned) : 'Not recorded', M, 68.5, { size: 14, bold: 'display', color: WHITE, width: CW / 2 - 4 });
  if (report.earned > 0) {
    put(report.saved < 0 ? 'Overspent' : report.running ? 'Left so far' : 'Saved', M + CW / 2, 62.5, { size: 9, color: ON_CLOTH });
    put(rupees(Math.abs(report.saved)), M + CW / 2, 68.5, { size: 14, bold: 'display', color: report.saved < 0 ? MORE : WHITE, width: CW / 2 });
  }
  if (used) {
    block(M, 72.5, CW, 2, GROOVE, 1);
    const part = Math.max(0, Math.min(1, report.spent / report.earned));
    if (part > 0) block(M, 72.5, Math.max(2, part * CW), 2, report.saved < 0 ? MORE : CREAM, 1);
    put(used, M, 79, { size: 9, color: ON_CLOTH });
  }
  paper.y = height + 5;

  const figures = keyFigures(report);
  if (figures.length) {
    const gap = 3;
    const wide = (CW - gap) / 2;
    figures.forEach((figure, i) => {
      const x = M + (i % 2) * (wide + gap);
      const top = paper.y + Math.floor(i / 2) * (19 + gap);
      block(x, top, wide, 19, SOFT, 2);
      put(figure.label, x + 4, top + 5.5, { size: 8.5, color: GREY, width: wide - 8 });
      put(figure.value, x + 4, top + 11.6, { size: 13.5, bold: 'display', width: wide - 8 });
      put(figure.note, x + 4, top + 16.2, { size: 8, color: GREY, width: wide - 8 });
    });
    paper.y += 2 * 19 + gap;
  }

  // ---------- Next to the month before ----------
  const now = totalsSoFar(report);
  const before = report.totalsBefore;
  if (report.spent > 0 && (now.length > 1 || before)) {
    const height = 34;
    heading(before ? `Compared with ${report.previousName}` : 'How the spending grew', height + 12);
    const next = key(`${format(month, 'MMMM')}: ${rupees(report.spent)}`, M, paper.y - 1, RED);
    if (before) key(`${report.previousName}: ${rupees(report.spentBefore)}${report.running ? ' in the end' : ''}`, next, paper.y - 1, GREY, [1.4, 1]);
    paper.y += 4;
    const length = Math.max(report.totals.length, before?.length || 0);
    const highest = Math.max(...now, ...(before || []));
    const base = paper.y + height;
    const at = (total, i) => [M + (i / (length - 1)) * CW, base - (Math.max(0, total) / highest) * height];
    [1, 0.5].forEach((part) => {
      line(base - part * height);
      put(shortAmount(highest * part), M, base - part * height + 3.2, { size: 7.5, color: GREY });
    });
    if (before) path(before.map(at), GREY, 0.5, [1.4, 1]);
    if (now.length > 1) path(now.map(at), RED, 0.8);
    const [endX, endY] = at(now[now.length - 1], now.length - 1);
    doc.setFillColor(...RED);
    doc.setDrawColor(...WHITE);
    doc.setLineWidth(0.4);
    doc.circle(endX, endY, 1.3, 'FD');
    line(base, GREY);
    [1, 10, 20, length].forEach((day) => put(day === 1 ? 'Day 1' : day, at(0, day - 1)[0], base + 4, { size: 7.5, color: GREY, align: day === 1 ? 'left' : day === length ? 'right' : 'center' }));
    paper.y = base + 5;
  }

  // ---------- Where the money went ----------
  if (report.items.length || report.gone.length) heading('Where the money went', 14);
  report.items.forEach((item) => {
    const title = wrap(item.name, CW - 42, 11, true);
    room(title.length * 5 + 8);
    title.forEach((text, i) => put(text, M, paper.y + i * 5, { size: 11, bold: true, width: CW - 42 }));
    put(rupees(item.amount), R, paper.y, { size: 11, bold: true, align: 'right', width: 40 });
    paper.y += (title.length - 1) * 5 + 2.6;
    block(M, paper.y, CW, 1.8, SOFT, 0.9);
    const long = (Math.max(0, item.amount) / report.items[0].amount) * CW;
    if (long > 0) block(M, paper.y, Math.max(1.8, long), 1.8, RED, 0.9);
    put(itemText(item, report.previousName), M, paper.y + 6, { size: 9, color: GREY });
    paper.y += 6;
    item.parts.forEach((part) => {
      const lines = wrap(part.name, CW - 46, 9.5);
      paper.y += 5.2;
      room((lines.length - 1) * 4.6);
      lines.forEach((text, i) => put(text, M + 4, paper.y + i * 4.6, { size: 9.5, width: CW - 46 }));
      put(rupees(part.amount), R, paper.y, { size: 9.5, align: 'right', width: 40 });
      paper.y += (lines.length - 1) * 4.6;
    });
    paper.y += 9;
  });
  if (report.gone.length) {
    wrap(goneText(report), CW, 9).forEach((text) => {
      room(0);
      put(text, M, paper.y, { size: 9, color: GREY });
      paper.y += 4.6;
    });
  }

  // ---------- What changed ----------
  const changes = report.changes.slice(0, 6);
  if (changes.length) {
    heading('Biggest changes', 18);
    put(`${report.comparedUntil ? `By day ${report.comparedUntil}, compared` : 'Compared'} with ${report.previousName}`, M, paper.y - 2.5, { size: 9, color: GREY });
    paper.y += 4.5;
    const middle = M + CW / 2;
    changes.forEach((c) => {
      room(9);
      const color = c.change > 0 ? RED : GREEN;
      put(c.name, M, paper.y, { size: 10, bold: true, width: CW - 72 });
      put(`${rupees(c.was)} before, ${rupees(c.is)} now`, R - 33, paper.y, { size: 8, color: GREY, align: 'right', width: 40 });
      put(moreOrLess(c.change), R, paper.y, { size: 10, bold: true, color, align: 'right', width: 32 });
      const long = Math.max(0.6, (Math.abs(c.change) / Math.abs(changes[0].change)) * (CW / 2));
      block(c.change > 0 ? middle : middle - long, paper.y + 2, long, 2, color);
      doc.setDrawColor(...GREY);
      doc.setLineWidth(0.2);
      doc.line(middle, paper.y + 1.4, middle, paper.y + 4.6);
      paper.y += 10;
    });
  }

  // ---------- The days ----------
  if (report.spent > 0) {
    const days = spentPerDay(report);
    const most = Math.max(...days);
    const first = getDay(startOfMonth(month));
    const rows = Math.ceil((first + days.length) / 7);
    const cell = CW / 7;
    const cellH = 12;
    heading('Day by day', rows * cellH + 9);
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((day, i) => put(day, M + (i + 0.5) * cell, paper.y - 1, { size: 8.5, color: GREY, align: 'center' }));
    paper.y += 1;
    days.forEach((spent, i) => {
      const x = M + ((first + i) % 7) * cell;
      const top = paper.y + Math.floor((first + i) / 7) * cellH;
      // The root keeps ordinary days apart when one day has the rent.
      const strength = Math.sqrt(Math.max(0, spent) / most);
      const dark = strength > 0.7;
      const future = new Date(month.getFullYear(), month.getMonth(), i + 1) > today;
      block(x + 0.5, top + 0.5, cell - 1, cellH - 1, spent > 0 ? mix([250, 230, 226], RED, strength) : SOFT, 1.2);
      put(i + 1, x + 2, top + 4, { size: 7, color: dark ? WHITE : spent > 0 ? INK : GREY });
      if (!future || spent) put(shortAmount(spent), x + cell / 2, top + 9.2, { size: 9.5, bold: spent > 0, color: dark ? WHITE : spent > 0 ? INK : GREY, align: 'center' });
    });
    paper.y += rows * cellH + 5;
    put(`Darker means more spent. Highest: ${rupees(most)} on ${days.indexOf(most) + 1} ${format(month, 'MMMM')}`, M, paper.y, { size: 9, color: GREY });
    paper.y += 5;
  }

  // ---------- The largest expenses ----------
  const largest = largestExpenses(report);
  if (largest.length > 1) {
    heading('Largest expenses', 14);
    largest.forEach((t, i) => {
      room(5);
      put(`${i + 1}`, M, paper.y, { size: 10, color: GREY });
      put([entryName(t), t.description].filter(Boolean).join(', '), M + 6, paper.y, { size: 10, width: CW - 48 });
      put(format(new Date(t.date), 'd MMM'), R - 26, paper.y, { size: 9, color: GREY, align: 'right' });
      put(rupees(amountOf(t)), R, paper.y, { size: 10, bold: true, align: 'right', width: 25 });
      paper.y += 6.4;
    });
    paper.y -= 2;
  }

  // ---------- The last 12 months ----------
  const months = lastMonths(transactions, month);
  if (months.filter((m) => m.recorded).length > 1) {
    const height = 40;
    heading('The last 12 months', height + 26);
    key('Earned', key('Spent', M, paper.y - 1, RED), paper.y - 1, GREEN);
    const base = paper.y + height + 3;
    const highest = Math.max(1, ...months.map((m) => Math.max(m.spent, m.earned)));
    const left = M + 12;
    const slot = (R - left) / 12;
    const row = (text, at, color) => put(text, M, at, { size: 7.5, color });
    block(left + 11 * slot, base - height - 1, slot, height + 16, SOFT);
    row('Spent', base + 9, INK);
    row('Earned', base + 13.2, GREY);
    months.forEach((m, i) => {
      const x = left + i * slot;
      const middle = x + slot / 2;
      const chosen = i === 11;
      [[m.spent, RED, middle - 3.3], [m.earned, GREEN, middle + 0.2]].forEach(([amount, color, from]) => {
        const h = (Math.max(0, amount) / highest) * height;
        if (h > 0) block(from, base - h, 3.1, h, color);
      });
      put(format(m.start, 'MMM'), middle, base + 4.5, { size: 7.5, bold: chosen, color: chosen ? INK : GREY, align: 'center' });
      put(m.recorded ? shortAmount(m.spent) : '\u2013', middle, base + 9, { size: 7.5, bold: true, align: 'center' });
      put(m.earned ? shortAmount(m.earned) : '\u2013', middle, base + 13.2, { size: 7.5, color: GREY, align: 'center' });
    });
    line(base, GREY);
    paper.y = base + 20;
    const average = averageText(months);
    const notes = [average && `Spent ${average}.`, report.running && `${format(month, 'MMMM')} is not over yet.`].filter(Boolean).join(' ');
    wrap(notes, CW, 9).forEach((text) => {
      put(text, M, paper.y, { size: 9, color: GREY });
      paper.y += 4.6;
    });
  }

  // ---------- The diary ----------
  const diary = diaryOf(report);
  if (diary.length) {
    heading('Diary', 18);
    put(diaryText(diary), R, paper.y - 8, { size: 9, color: GREY, align: 'right' });
    const left = M + 18;
    diary.forEach(({ date, entries }) => {
      // The day in a box, and again at the top of the next page if its notes go on there.
      const badge = () => {
        block(M, paper.y - 4, 13, 13, PALE_AMBER, 2);
        put(date.getDate(), M + 6.5, paper.y + 2, { size: 14, bold: 'display', align: 'center' });
        put(format(date, 'EEE'), M + 6.5, paper.y + 6.3, { size: 8, color: GREY, align: 'center' });
      };
      room(14);
      badge();
      let top = paper.y; // the last line has to clear the box
      const next = (step) => {
        paper.y += step;
        if (room(0)) { badge(); top = paper.y; }
      };
      const print = (text, options) => {
        put(text, left, paper.y, options);
        block(left - 3, paper.y - 3.4, 0.6, 4.8, AMBER);
      };
      entries.forEach((t, i) => {
        if (i) next(3);
        print(format(new Date(t.date), 'h:mm a'), { size: 8, color: GREY });
        String(t.description ?? '').split('\n').flatMap((text) => (text.trim() ? wrap(text, R - left, 10) : [''])).forEach((text) => {
          next(4.8);
          print(text, { size: 10, width: R - left });
        });
        paper.y += 4.8;
      });
      paper.y = Math.max(paper.y + 3, top + 15);
    });
  }

  // ---------- Every income and expense ----------
  const perDay = entriesPerDay({ entries: report.entries.filter((t) => !isNote(t)) });
  if (perDay.length) heading('All entries', 14);
  perDay.forEach(({ date, spent, entries }) => {
    const day = (more = '') => put(`${format(date, 'EEE, d MMMM')}${more}`, M, paper.y, { size: 9.5, bold: true, color: GREY });
    if (!room(9)) line(paper.y - 4.5);
    day();
    if (entries.length > 1 && spent > 0) put(`Spent ${rupees(spent)}`, R, paper.y, { size: 9, color: GREY, align: 'right' });
    paper.y += 5.4;
    entryRows(entries, { onNewPage: () => { day(', continued'); paper.y += 5.4; } });
    paper.y += 3.5;
  });

  finish();
  return doc;
};
