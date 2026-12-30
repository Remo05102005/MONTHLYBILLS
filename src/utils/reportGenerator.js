import { jsPDF } from 'jspdf';
import { format, getDay, isSameMonth, startOfMonth } from 'date-fns';
import {
  amountOf, comparisonText, entriesPerDay, entryName, goneText, isIncome, itemText, monthReport, moreOrLess, rupees, spentPerDay, spentPerMonth,
} from './monthReport';
import { bold as boldFont, regular as regularFont } from './reportFont';

const INK = [15, 23, 42];
const GREY = [84, 98, 120];
const SOFT = [241, 245, 249];
const LINE = [226, 232, 240];
const BLUE = [25, 103, 210];
const PALE = [190, 211, 244];
const RED = [185, 28, 28];
const GREEN = [21, 128, 61];
const WHITE = [255, 255, 255];

const MM = 25.4 / 72; // one point in millimetres
const SHARP = 4; // pixels per point for text drawn as a picture

const short = (n) => {
  const v = Math.round(n);
  if (v >= 99950) return `${(v / 100000).toFixed(1)}L`;
  if (v >= 9950) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
};

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// The font of the PDF knows western letters and the rupee sign. Telugu, Hindi and emoji are drawn by the phone.
const needsPicture = (text) => /[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20B9]/.test(text);

const pictureFont = (size, bold) => `${bold ? 'bold ' : ''}${size * SHARP}px sans-serif`;

/**
 * The month as a PDF: the summary, where the money went, the days, the last 12 months and every entry.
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

  // ---------- The month ----------
  block(0, 0, W, 24, INK);
  put(name, M, 15.5, { size: 18, bold: true, color: WHITE, width: 84 });
  put('Monthly report', R, 15.5, { size: 10, color: [203, 213, 225], align: 'right', width: 38 });

  put(report.running ? `Spent until ${format(today, 'd MMMM')}` : 'Spent', M, 34, { size: 10.5, color: GREY });
  put(rupees(report.spent), M, 44.5, { size: 26, bold: true });
  put(comparisonText(report), M, 52, {
    size: 11,
    bold: true,
    color: !report.change || Math.abs(report.change) < 1 ? GREY : report.change > 0 ? RED : GREEN,
  });
  y = 57.5;
  if (report.biggest) {
    put(`Biggest change: ${report.biggest.name}, ${moreOrLess(report.biggest.change)}`, M, y, { color: GREY });
    y += 5.5;
  }

  block(M, y, CW, 17, SOFT, 2);
  put('Earned', M + 5, y + 6.5, { size: 9, color: GREY });
  put(report.earned > 0 ? rupees(report.earned) : 'Not recorded', M + 5, y + 12.8, { size: 12.5, bold: true, width: CW / 2 - 8 });
  if (report.earned > 0) {
    put(report.saved < 0 ? 'Spent more than earned' : report.running ? 'Left so far' : 'Saved', M + CW / 2, y + 6.5, { size: 9, color: GREY });
    put(rupees(Math.abs(report.saved)), M + CW / 2, y + 12.8, { size: 12.5, bold: true, color: report.saved < 0 ? RED : INK, width: CW / 2 - 4 });
  }
  y += 21;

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
      put(i + 1, x + 2, top + 4, { size: 7, color: dark ? WHITE : GREY });
      if (!future || spent) put(short(spent), x + cell / 2, top + 9.2, { size: 9.5, bold: spent > 0, color: dark ? WHITE : spent > 0 ? INK : GREY, align: 'center' });
    });
    y += rows * cellH + 5;
    put(`Darker means more spent. Highest: ${rupees(most)} on ${days.indexOf(most) + 1} ${format(month, 'MMMM')}`, M, y, { size: 9, color: GREY });
    y += 5;
  }

  // ---------- The last 12 months ----------
  const months = spentPerMonth(transactions, month);
  if (months.filter((m) => m.spent > 0).length > 1) {
    const height = 42;
    heading('Spent in the last 12 months', height + 14);
    const base = y + height + 2;
    const highest = Math.max(...months.map((m) => m.spent));
    const slot = CW / 12;
    months.forEach((m, i) => {
      const x = M + i * slot;
      const chosen = isSameMonth(m.start, month);
      const h = (Math.max(0, m.spent) / highest) * height;
      if (h > 0) block(x + 1, base - h, slot - 2, h, chosen ? BLUE : PALE);
      if (m.recorded) put(short(m.spent), x + slot / 2, base - h - 1.5, { size: 8, bold: chosen, align: 'center' });
      put(format(m.start, 'MMM'), x + slot / 2, base + 4.5, { size: 8, bold: chosen, color: chosen ? INK : GREY, align: 'center' });
    });
    line(base, GREY);
    y = base + 10;
    if (report.running) {
      put(`${format(month, 'MMMM')} is not over yet.`, M, y, { size: 9, color: GREY });
      y += 5;
    }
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
