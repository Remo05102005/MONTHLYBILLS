import { jsPDF } from 'jspdf';
import { format, getDay, startOfMonth } from 'date-fns';
import {
  amountOf, averageText, comparisonText, entriesPerDay, entryName, goneText, isIncome, itemText, keyFigures, largestExpenses, lastMonths, monthReport,
  moreOrLess, rupees, shortAmount, spentPerDay, totalsSoFar, usedText,
} from './monthReport';
import { bold as boldFont, regular as regularFont } from './reportFont';

const INK = [15, 23, 42];
const GREY = [84, 98, 120];
const SOFT = [241, 245, 249];
const LINE = [226, 232, 240];
const BLUE = [25, 103, 210];
const MUTED = [182, 194, 212];
const NIGHT_LINE = [51, 62, 84];
const RED = [185, 28, 28];
const GREEN = [27, 140, 80];
const WHITE = [255, 255, 255];

const MM = 25.4 / 72; // one point in millimetres
const SHARP = 4; // pixels per point for text drawn as a picture

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// The font of the PDF knows western letters and the rupee sign. Telugu, Hindi and emoji are drawn by the phone.
const needsPicture = (text) => /[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20B9]/.test(text);

const pictureFont = (size, bold) => `${bold ? 'bold ' : ''}${size * SHARP}px sans-serif`;

/**
 * The month as a PDF: one page that says it all, then where the money went, the changes, the days, the largest
 * expenses, the last 12 months and every entry.
 * The page is A5, so that it can be read on a phone without zooming. Each part starts where the one before ends.
 *
 * @param {Array} transactions the entries of `month` and of the 11 months before it
 */
export const generateMonthlyReport = (transactions, month, today = new Date()) => {
  const report = monthReport(transactions, month, today);
  const doc = new jsPDF({ format: 'a5', compress: true });
  [['normal', regularFont], ['bold', boldFont]].forEach(([style, data]) => {
    doc.addFileToVFS(`report-${style}.ttf`, data);
    doc.addFont(`report-${style}.ttf`, 'report', style);
  });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 11;
  const R = W - M;
  const CW = W - 2 * M;
  const TOP = 22;
  const BOTTOM = H - 15;
  const name = format(month, 'MMMM yyyy');
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');
  let y = 0; // where the next thing goes

  const setFont = (size, bold) => {
    doc.setFont('report', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
  };

  const widthOf = (text, size, bold) => {
    if (pen && needsPicture(text)) {
      pen.font = pictureFont(size, bold);
      return (pen.measureText(text).width / SHARP) * MM;
    }
    setFont(size, bold);
    return doc.getTextWidth(text);
  };

  const shorten = (text, width, size, bold) => {
    if (widthOf(text, size, bold) <= width) return text;
    const letters = Array.from(text);
    while (letters.length > 1 && widthOf(`${letters.join('')}\u2026`, size, bold) > width) letters.pop();
    return `${letters.join('')}\u2026`;
  };

  /** One line of text. `at` is the line it stands on. */
  const put = (value, x, at, { size = 10, bold = false, color = INK, align = 'left', width = CW } = {}) => {
    const text = shorten(String(value ?? '').replace(/\s+/g, ' ').trim(), width, size, bold);
    if (!text) return;
    if (pen && needsPicture(text)) {
      const wide = widthOf(text, size, bold);
      canvas.width = Math.ceil((wide / MM) * SHARP) + 2;
      canvas.height = Math.ceil(size * SHARP * 1.8);
      pen.font = pictureFont(size, bold);
      pen.fillStyle = `rgb(${color.join(',')})`;
      pen.fillText(text, 0, size * SHARP * 1.2);
      const left = align === 'right' ? x - wide : align === 'center' ? x - wide / 2 : x;
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', left, at - size * 1.2 * MM, (canvas.width / SHARP) * MM, (canvas.height / SHARP) * MM, undefined, 'FAST');
      return;
    }
    setFont(size, bold);
    doc.setTextColor(...color);
    doc.text(text, x, at, { align });
  };

  const wrap = (value, width, size, bold) => {
    const lines = [];
    String(value ?? '').split(/\s+/).filter(Boolean).forEach((word) => {
      const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && widthOf(longer, size, bold) <= width) lines[lines.length - 1] = longer;
      else lines.push(word);
    });
    return lines;
  };

  const block = (x, top, w, h, color, round = 0) => {
    doc.setFillColor(...color);
    if (round) doc.roundedRect(x, top, w, h, round, round, 'F');
    else doc.rect(x, top, w, h, 'F');
  };

  const line = (at, color = LINE) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(0.2);
    doc.line(M, at, R, at);
  };

  /** Goes to a new page if less than `height` is left on this one. True if it did. */
  const room = (height) => {
    if (y + height <= BOTTOM) return false;
    doc.addPage();
    put(name, M, 11, { size: 9, bold: true, color: GREY });
    line(14);
    y = TOP;
    return true;
  };

  /** A heading, on the same page as at least `height` of what follows. */
  const heading = (text, height) => {
    y += 7;
    room(8 + height);
    put(text, M, y, { size: 13, bold: true });
    y += 8;
  };

  /** Points joined by a line. `dash` is [on, off] in millimetres. */
  const path = (points, color, width, dash = []) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(width);
    doc.setLineCap(dash.length ? 'butt' : 'round');
    doc.setLineJoin('round');
    doc.setLineDashPattern(dash, 0);
    const [[x0, y0], ...rest] = points;
    doc.lines(rest.map(([x, at], i) => [x - points[i][0], at - points[i][1]]), x0, y0, [1, 1], 'S');
    doc.setLineDashPattern([], 0);
  };

  /** What a colour stands for. Gives the place where the next one can start. */
  const key = (text, x, at, color, dash) => {
    if (dash) path([[x, at - 1.1], [x + 6, at - 1.1]], color, 0.6, dash);
    else block(x, at - 1.7, 6, 1.3, color, 0.6);
    put(text, x + 7.5, at, { size: 9 });
    return x + 13 + widthOf(text, 9);
  };

  // ---------- The month ----------
  const used = usedText(report);
  const night = used ? 84 : 74;
  const same = !report.change || Math.abs(report.change) < 1;
  block(0, 0, W, night, INK);
  put(name, M, 14, { size: 15, bold: true, color: WHITE, width: 84 });
  put('Monthly report', R, 14, { size: 9.5, color: MUTED, align: 'right', width: 38 });
  line(19, NIGHT_LINE);
  put(report.running ? `Spent until ${format(today, 'd MMMM')}` : 'Spent', M, 27.5, { size: 10, color: MUTED });
  put(rupees(report.spent), M, 38.5, { size: 28, bold: true, color: WHITE });
  put(comparisonText(report), M, 46, { size: 11, bold: true, color: same ? MUTED : report.change > 0 ? [252, 165, 165] : [134, 239, 172] });
  if (report.biggest) put(`Biggest change: ${report.biggest.name}, ${moreOrLess(report.biggest.change)}`, M, 51.5, { size: 9.5, color: MUTED });
  line(56, NIGHT_LINE);
  put('Earned', M, 62.5, { size: 9, color: MUTED });
  put(report.earned > 0 ? rupees(report.earned) : 'Not recorded', M, 68.5, { size: 12.5, bold: true, color: WHITE, width: CW / 2 - 4 });
  if (report.earned > 0) {
    put(report.saved < 0 ? 'Overspent' : report.running ? 'Left so far' : 'Saved', M + CW / 2, 62.5, { size: 9, color: MUTED });
    put(rupees(Math.abs(report.saved)), M + CW / 2, 68.5, { size: 12.5, bold: true, color: report.saved < 0 ? [252, 165, 165] : WHITE, width: CW / 2 });
  }
  if (used) {
    block(M, 72.5, CW, 2, NIGHT_LINE, 1);
    const part = Math.max(0, Math.min(1, report.spent / report.earned));
    if (part > 0) block(M, 72.5, Math.max(2, part * CW), 2, report.saved < 0 ? [252, 165, 165] : [96, 165, 250], 1);
    put(used, M, 79, { size: 9, color: MUTED });
  }
  y = night + 5;

  const figures = keyFigures(report);
  if (figures.length) {
    const gap = 3;
    const wide = (CW - gap) / 2;
    figures.forEach((figure, i) => {
      const x = M + (i % 2) * (wide + gap);
      const top = y + Math.floor(i / 2) * (19 + gap);
      block(x, top, wide, 19, SOFT, 2);
      put(figure.label, x + 4, top + 5.5, { size: 8.5, color: GREY, width: wide - 8 });
      put(figure.value, x + 4, top + 11.6, { size: 13, bold: true, width: wide - 8 });
      put(figure.note, x + 4, top + 16.2, { size: 8, color: GREY, width: wide - 8 });
    });
    y += 2 * 19 + gap;
  }

  // ---------- Next to the month before ----------
  const now = totalsSoFar(report);
  const before = report.totalsBefore;
  if (report.spent > 0 && (now.length > 1 || before)) {
    const height = 34;
    heading(before ? `Compared with ${report.previousName}` : 'How the spending grew', height + 12);
    const next = key(`${format(month, 'MMMM')}: ${rupees(report.spent)}`, M, y - 1, BLUE);
    if (before) key(`${report.previousName}: ${rupees(report.spentBefore)}${report.running ? ' in the end' : ''}`, next, y - 1, GREY, [1.4, 1]);
    y += 4;
    const length = Math.max(report.totals.length, before?.length || 0);
    const highest = Math.max(...now, ...(before || []));
    const base = y + height;
    const at = (total, i) => [M + (i / (length - 1)) * CW, base - (Math.max(0, total) / highest) * height];
    [1, 0.5].forEach((part) => {
      line(base - part * height);
      put(shortAmount(highest * part), M, base - part * height + 3.2, { size: 7.5, color: GREY });
    });
    if (before) path(before.map(at), GREY, 0.5, [1.4, 1]);
    if (now.length > 1) path(now.map(at), BLUE, 0.8);
    const [endX, endY] = at(now[now.length - 1], now.length - 1);
    doc.setFillColor(...BLUE);
    doc.setDrawColor(...WHITE);
    doc.setLineWidth(0.4);
    doc.circle(endX, endY, 1.3, 'FD');
    line(base, GREY);
    [1, 10, 20, length].forEach((day) => put(day === 1 ? 'Day 1' : day, at(0, day - 1)[0], base + 4, { size: 7.5, color: GREY, align: day === 1 ? 'left' : day === length ? 'right' : 'center' }));
    y = base + 5;
  }

  // ---------- Where the money went ----------
  if (report.items.length || report.gone.length) heading('Where the money went', 14);
  report.items.forEach((item) => {
    const title = wrap(item.name, CW - 42, 11, true);
    room(title.length * 5 + 8);
    title.forEach((text, i) => put(text, M, y + i * 5, { size: 11, bold: true, width: CW - 42 }));
    put(rupees(item.amount), R, y, { size: 11, bold: true, align: 'right', width: 40 });
    y += (title.length - 1) * 5 + 2.6;
    block(M, y, CW, 1.8, SOFT, 0.9);
    const long = (Math.max(0, item.amount) / report.items[0].amount) * CW;
    if (long > 0) block(M, y, Math.max(1.8, long), 1.8, BLUE, 0.9);
    put(itemText(item, report.previousName), M, y + 6, { size: 9, color: GREY });
    y += 6;
    item.parts.forEach((part) => {
      const lines = wrap(part.name, CW - 46, 9.5);
      y += 5.2;
      room((lines.length - 1) * 4.6);
      lines.forEach((text, i) => put(text, M + 4, y + i * 4.6, { size: 9.5, width: CW - 46 }));
      put(rupees(part.amount), R, y, { size: 9.5, align: 'right', width: 40 });
      y += (lines.length - 1) * 4.6;
    });
    y += 9;
  });
  if (report.gone.length) {
    wrap(goneText(report), CW, 9).forEach((text) => {
      room(0);
      put(text, M, y, { size: 9, color: GREY });
      y += 4.6;
    });
  }

  // ---------- What changed ----------
  const changes = report.changes.slice(0, 6);
  if (changes.length) {
    heading('Biggest changes', 18);
    put(`${report.comparedUntil ? `By day ${report.comparedUntil}, compared` : 'Compared'} with ${report.previousName}`, M, y - 2.5, { size: 9, color: GREY });
    y += 4.5;
    const middle = M + CW / 2;
    changes.forEach((c) => {
      room(9);
      const color = c.change > 0 ? RED : GREEN;
      put(c.name, M, y, { size: 10, bold: true, width: CW - 72 });
      put(`${rupees(c.was)} before, ${rupees(c.is)} now`, R - 33, y, { size: 8, color: GREY, align: 'right', width: 40 });
      put(moreOrLess(c.change), R, y, { size: 10, bold: true, color, align: 'right', width: 32 });
      const long = Math.max(0.6, (Math.abs(c.change) / Math.abs(changes[0].change)) * (CW / 2));
      block(c.change > 0 ? middle : middle - long, y + 2, long, 2, color);
      doc.setDrawColor(...GREY);
      doc.setLineWidth(0.2);
      doc.line(middle, y + 1.4, middle, y + 4.6);
      y += 10;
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
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((day, i) => put(day, M + (i + 0.5) * cell, y - 1, { size: 8.5, color: GREY, align: 'center' }));
    y += 1;
    days.forEach((spent, i) => {
      const x = M + ((first + i) % 7) * cell;
      const top = y + Math.floor((first + i) / 7) * cellH;
      // The root keeps ordinary days apart when one day has the rent.
      const strength = Math.sqrt(Math.max(0, spent) / most);
      const dark = strength > 0.7;
      const future = new Date(month.getFullYear(), month.getMonth(), i + 1) > today;
      block(x + 0.5, top + 0.5, cell - 1, cellH - 1, spent > 0 ? mix([232, 240, 253], BLUE, strength) : SOFT, 1.2);
      put(i + 1, x + 2, top + 4, { size: 7, color: dark ? WHITE : spent > 0 ? INK : GREY });
      if (!future || spent) put(shortAmount(spent), x + cell / 2, top + 9.2, { size: 9.5, bold: spent > 0, color: dark ? WHITE : spent > 0 ? INK : GREY, align: 'center' });
    });
    y += rows * cellH + 5;
    put(`Darker means more spent. Highest: ${rupees(most)} on ${days.indexOf(most) + 1} ${format(month, 'MMMM')}`, M, y, { size: 9, color: GREY });
    y += 5;
  }

  // ---------- The largest expenses ----------
  const largest = largestExpenses(report);
  if (largest.length > 1) {
    heading('Largest expenses', 14);
    largest.forEach((t, i) => {
      room(5);
      put(`${i + 1}`, M, y, { size: 10, color: GREY });
      put([entryName(t), t.description].filter(Boolean).join(', '), M + 6, y, { size: 10, width: CW - 48 });
      put(format(new Date(t.date), 'd MMM'), R - 26, y, { size: 9, color: GREY, align: 'right' });
      put(rupees(amountOf(t)), R, y, { size: 10, bold: true, align: 'right', width: 25 });
      y += 6.4;
    });
    y -= 2;
  }

  // ---------- The last 12 months ----------
  const months = lastMonths(transactions, month);
  if (months.filter((m) => m.recorded).length > 1) {
    const height = 40;
    heading('The last 12 months', height + 26);
    key('Earned', key('Spent', M, y - 1, BLUE), y - 1, GREEN);
    const base = y + height + 3;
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
      [[m.spent, BLUE, middle - 3.3], [m.earned, GREEN, middle + 0.2]].forEach(([amount, color, from]) => {
        const h = (Math.max(0, amount) / highest) * height;
        if (h > 0) block(from, base - h, 3.1, h, color);
      });
      put(format(m.start, 'MMM'), middle, base + 4.5, { size: 7.5, bold: chosen, color: chosen ? INK : GREY, align: 'center' });
      put(m.recorded ? shortAmount(m.spent) : '\u2013', middle, base + 9, { size: 7.5, bold: true, align: 'center' });
      put(m.earned ? shortAmount(m.earned) : '\u2013', middle, base + 13.2, { size: 7.5, color: GREY, align: 'center' });
    });
    line(base, GREY);
    y = base + 20;
    const average = averageText(months);
    const notes = [average && `Spent ${average}.`, report.running && `${format(month, 'MMMM')} is not over yet.`].filter(Boolean).join(' ');
    wrap(notes, CW, 9).forEach((text) => {
      put(text, M, y, { size: 9, color: GREY });
      y += 4.6;
    });
  }

  // ---------- Every entry ----------
  const perDay = entriesPerDay(report);
  if (perDay.length) heading('All entries', 14);
  perDay.forEach(({ date, spent, entries }) => {
    const day = (more = '') => put(`${format(date, 'EEE, d MMMM')}${more}`, M, y, { size: 9.5, bold: true, color: GREY });
    if (!room(9)) line(y - 4.5);
    day();
    if (entries.length > 1 && spent > 0) put(`Spent ${rupees(spent)}`, R, y, { size: 9, color: GREY, align: 'right' });
    y += 5.4;
    entries.forEach((t) => {
      const title = wrap(entryName(t), CW - 42, 10);
      const note = wrap(t.description, CW - 42, 9);
      if (room((title.length - 1) * 4.6 + note.length * 4.3)) {
        day(', continued');
        y += 5.4;
      }
      put(`${isIncome(t) ? '+' : ''}${rupees(amountOf(t))}`, R, y, { bold: isIncome(t), color: isIncome(t) ? GREEN : INK, align: 'right', width: 40 });
      title.forEach((text, i) => put(text, M, y + i * 4.6, { width: CW - 42 }));
      y += (title.length - 1) * 4.6;
      note.forEach((text) => {
        y += 4.3;
        put(text, M, y, { size: 9, color: GREY, width: CW - 42 });
      });
      y += 5.4;
    });
    y += 3.5;
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    put('Made with care by Revanthvenkat Pasupuleti', M, H - 7, { size: 8, color: GREY, width: 95 });
    put(`${i} of ${pages}`, R, H - 7, { size: 8, color: GREY, align: 'right' });
  }
  return doc;
};
