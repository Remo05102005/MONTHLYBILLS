import { jsPDF } from 'jspdf';
import { format, getDay, isSameMonth, startOfMonth } from 'date-fns';
import { comparisonText, isIncome, itemText, monthReport, spentPerDay, spentPerMonth } from './monthReport';

const INK = [15, 23, 42];
const GREY = [84, 98, 120];
const SOFT = [241, 245, 249];
const LINE = [226, 232, 240];
const BLUE = [37, 99, 235];
const PALE = [191, 210, 250];
const RED = [185, 28, 28];
const GREEN = [21, 128, 61];
const WHITE = [255, 255, 255];

const MM = 25.4 / 72; // one point in millimetres
const SHARP = 4; // pixels per point for text drawn as a picture

// jsPDF's own fonts have no rupee sign.
const money = (n) => `${Math.round(n) < 0 ? '-' : ''}Rs. ${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;

const short = (n) => {
  const v = Math.round(n);
  if (v >= 99950) return `${(v / 100000).toFixed(1)}L`;
  if (v >= 9950) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
  return String(v);
};

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// jsPDF's own fonts know only western letters. Telugu, Hindi, the rupee sign and emoji are drawn by the phone.
// eslint-disable-next-line no-control-regex
const needsPicture = (text) => /[^\x00-\xFF]/.test(text);

const pictureFont = (size, bold) => `${bold ? 'bold ' : ''}${size * SHARP}px sans-serif`;

/**
 * The month as a PDF: the summary, the days with the last 12 months, and every entry.
 * The page is A5, so that it can be read on a phone without zooming.
 *
 * @param {Array} transactions the entries of `month` and of the 11 months before it
 */
export const generateMonthlyReport = (transactions, month, today = new Date()) => {
  const report = monthReport(transactions, month, today);
  const doc = new jsPDF({ format: 'a5' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 10;
  const CW = W - 2 * M;
  const BOTTOM = H - 16;
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');

  const widthOf = (text, size, bold) => {
    if (pen && needsPicture(text)) {
      pen.font = pictureFont(size, bold);
      return (pen.measureText(text).width / SHARP) * MM;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    return doc.getTextWidth(text);
  };

  const shorten = (text, width, size, bold) => {
    if (widthOf(text, size, bold) <= width) return text;
    const letters = Array.from(text);
    while (letters.length > 1 && widthOf(`${letters.join('')}...`, size, bold) > width) letters.pop();
    return `${letters.join('')}...`;
  };

  /** One line of text. `y` is the line it stands on. */
  const put = (value, x, y, { size = 10, bold = false, color = INK, align = 'left', width = CW } = {}) => {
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
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', left, y - size * 1.2 * MM, (canvas.width / SHARP) * MM, (canvas.height / SHARP) * MM, undefined, 'FAST');
      return;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(text, x, y, { align });
  };

  const wrap = (value, width, size) => {
    const lines = [];
    String(value ?? '').split(/\s+/).filter(Boolean).forEach((word) => {
      const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && widthOf(longer, size) <= width) lines[lines.length - 1] = longer;
      else lines.push(word);
    });
    return lines;
  };

  const block = (x, y, w, h, color, round = 0) => {
    doc.setFillColor(...color);
    if (round) doc.roundedRect(x, y, w, h, round, round, 'F');
    else doc.rect(x, y, w, h, 'F');
  };

  const title = (text) => {
    block(0, 0, W, 18, INK);
    put(text, M, 11.5, { size: 14, bold: true, color: WHITE, width: 74 });
    put(format(month, 'MMMM yyyy'), W - M, 11.5, { size: 10, color: WHITE, align: 'right', width: 50 });
  };

  // ---------- 1. The month ----------
  title('Monthly report');
  put(report.running ? 'Spent so far' : 'Spent', M, 28, { size: 11, color: GREY });
  put(money(report.spent), M, 38, { size: 24, bold: true });
  if (report.spent > 0 || report.change !== null) {
    put(comparisonText(report, money), M, 45.5, {
      size: 11,
      bold: true,
      color: !report.change || Math.abs(report.change) < 1 ? GREY : report.change > 0 ? RED : GREEN,
    });
  }
  if (report.biggest) {
    put(`Biggest change: ${report.biggest.name}, ${money(Math.abs(report.biggest.change))} ${report.biggest.change > 0 ? 'more' : 'less'}`, M, 51.5, { color: GREY });
  }

  block(M, 56, CW, 17, SOFT, 2);
  put('Earned', M + 4, 62, { size: 9, color: GREY });
  put(report.earned > 0 ? money(report.earned) : 'Not recorded', M + 4, 69, { size: 12, bold: true, width: CW / 2 - 8 });
  if (report.earned > 0) {
    put(report.saved < 0 ? 'Spent more than earned' : report.running ? 'Left so far' : 'Saved', M + CW / 2, 62, { size: 9, color: GREY });
    put(money(Math.abs(report.saved)), M + CW / 2, 69, { size: 12, bold: true, color: report.saved < 0 ? RED : INK, width: CW / 2 - 4 });
  }

  let y = 84;
  put('Where the money went', M, y, { size: 12, bold: true });
  y += 9;
  if (!report.items.length) put('No expenses recorded.', M, y, { color: GREY });
  report.items.forEach((item) => {
    if (y + 7 > BOTTOM) {
      doc.addPage();
      title('Where the money went');
      y = 28;
    }
    put(item.name, M, y, { size: 11, bold: true, width: 74 });
    put(money(item.amount), W - M, y, { size: 11, bold: true, align: 'right', width: 48 });
    block(M, y + 2, CW, 2, SOFT);
    block(M, y + 2, Math.max(0.5, (Math.max(0, item.amount) / report.items[0].amount) * CW || 0), 2, BLUE);
    put(itemText(item, report.previousName, money), M, y + 8, { size: 9, color: GREY });
    y += 14;
  });
  if (report.gone.length) {
    const text = `Nothing this time: ${report.gone.map((g) => `${g.name} (${money(g.amount)} in ${report.previousName})`).join(', ')}`;
    wrap(text, CW, 9).forEach((line) => {
      if (y > BOTTOM) {
        doc.addPage();
        title('Where the money went');
        y = 28;
      }
      put(line, M, y, { size: 9, color: GREY });
      y += 4.5;
    });
  }

  // ---------- 2. The days, and the last 12 months ----------
  if (report.entries.length) {
    doc.addPage();
    title('Day by day');
    const days = spentPerDay(report);
    const most = Math.max(...days);
    const first = getDay(startOfMonth(month));
    const cell = CW / 7;
    const cellH = 13;
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((name, i) => put(name, M + (i + 0.5) * cell, 26, { size: 9, color: GREY, align: 'center' }));
    days.forEach((spent, i) => {
      const x = M + ((first + i) % 7) * cell;
      const top = 28 + Math.floor((first + i) / 7) * cellH;
      const strength = most > 0 ? Math.max(0, spent) / most : 0;
      const future = new Date(month.getFullYear(), month.getMonth(), i + 1) > today;
      const ink = strength > 0.6 ? WHITE : INK;
      block(x + 0.5, top + 0.5, cell - 1, cellH - 1, spent > 0 ? mix([219, 231, 254], BLUE, strength) : SOFT, 1);
      put(i + 1, x + 2, top + 4.2, { size: 7, color: strength > 0.6 ? WHITE : GREY });
      if (!future || spent) put(short(spent), x + cell / 2, top + 9.8, { size: 10, bold: spent > 0, color: spent > 0 ? ink : GREY, align: 'center' });
    });
    const after = 28 + Math.ceil((first + days.length) / 7) * cellH + 5;
    put(`Darker = more spent. Highest: ${money(most)} on ${days.indexOf(most) + 1} ${format(month, 'MMMM')}`, M, after, { size: 9, color: GREY });

    const months = spentPerMonth(transactions, month);
    if (months.filter((m) => m.recorded).length > 1) {
      const base = H - 25;
      const chartTop = after + 24;
      const highest = Math.max(1, ...months.map((m) => m.spent));
      const slot = CW / 12;
      put('Spent in the last 12 months', M, after + 13, { size: 12, bold: true });
      months.forEach((m, i) => {
        const x = M + i * slot;
        const chosen = isSameMonth(m.start, month);
        const h = (Math.max(0, m.spent) / highest) * (base - chartTop);
        if (h > 0) block(x + 1, base - h, slot - 2, h, chosen ? BLUE : PALE);
        if (m.recorded) put(short(m.spent), x + slot / 2, base - h - 1.5, { size: 8, bold: chosen, align: 'center' });
        put(format(m.start, 'MMM'), x + slot / 2, base + 4.5, { size: 8, bold: chosen, color: chosen ? INK : GREY, align: 'center' });
      });
      doc.setDrawColor(...GREY);
      doc.setLineWidth(0.2);
      doc.line(M, base, W - M, base);
    }

    // ---------- 3. Every entry ----------
    doc.addPage();
    title('All entries');
    y = 27;
    [...report.entries].sort((a, b) => new Date(a.date) - new Date(b.date)).forEach((t) => {
      const note = wrap(t.description, CW - 20, 9);
      if (y + note.length * 4.5 > BOTTOM) {
        doc.addPage();
        title('All entries');
        y = 27;
      }
      put(format(new Date(t.date), 'd MMM'), M, y, { size: 9, color: GREY });
      put([t.category || 'Others', t.subCategory].filter(Boolean).join(' - '), M + 16, y, { width: 72 });
      put(`${isIncome(t) ? '+ ' : ''}${money(Number(t.amount) || 0)}`, W - M, y, { bold: true, color: isIncome(t) ? GREEN : INK, align: 'right', width: 38 });
      note.forEach((line, i) => put(line, M + 16, y + 4.5 * (i + 1), { size: 9, color: GREY, width: CW - 16 }));
      y += 4.5 * note.length + 3;
      doc.setDrawColor(...LINE);
      doc.setLineWidth(0.2);
      doc.line(M, y, W - M, y);
      y += 5;
    });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    put('Made with care by Revanthvenkat Pasupuleti', M, H - 7, { size: 8, color: GREY, width: 95 });
    put(`${i} of ${pages}`, W - M, H - 7, { size: 8, color: GREY, align: 'right' });
  }
  return doc;
};
