import { jsPDF } from 'jspdf';
import { amountOf, entryName, isIncome, isNote, rupees } from './monthReport';
import { bold as boldFont, regular as regularFont } from './reportFont';

// The paper that the PDFs of a month and of a day are drawn on: the font, Telugu, page breaks and the footer.

export const INK = [15, 23, 42];
export const GREY = [84, 98, 120];
export const SOFT = [241, 245, 249];
export const LINE = [226, 232, 240];
export const BLUE = [25, 103, 210];
export const MUTED = [182, 194, 212];
export const NIGHT_LINE = [51, 62, 84];
export const RED = [185, 28, 28];
export const GREEN = [27, 140, 80];
export const AMBER = [217, 119, 6];
export const PALE_AMBER = [254, 243, 224];
export const WHITE = [255, 255, 255];

const MM = 25.4 / 72; // one point in millimetres
const SHARP = 4; // pixels per point for text drawn as a picture

export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// The font of the PDF knows western letters and the rupee sign. Telugu, Hindi and emoji are drawn by the phone.
const needsPicture = (text) => /[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20B9]/.test(text);

const pictureFont = (size, bold) => `${bold ? 'bold ' : ''}${size * SHARP}px sans-serif`;

/**
 * A new PDF and what is needed to draw on it. The page is A5, so that it can be read on a phone without zooming.
 *
 * @param {string} name stands at the top of every page after the first
 */
export const newPaper = (name) => {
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
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d');
  const paper = { doc, W, H, M, R, CW, y: 0 }; // y: where the next thing goes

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
    if (paper.y + height <= BOTTOM) return false;
    doc.addPage();
    put(name, M, 11, { size: 9, bold: true, color: GREY });
    line(14);
    paper.y = TOP;
    return true;
  };

  /** A heading, on the same page as at least `height` of what follows. */
  const heading = (text, height) => {
    paper.y += 7;
    room(8 + height);
    put(text, M, paper.y, { size: 13, bold: true });
    paper.y += 8;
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

  /** Entries under each other: the name, a note below it, and the amount. The words of a note can go on over several pages. */
  const entryRows = (entries, { noteOf = (t) => t.description, onNewPage = () => {} } = {}) => {
    entries.forEach((t) => {
      if (isNote(t)) {
        const lines = String(noteOf(t) ?? '').split('\n').flatMap((text) => wrap(text, CW, 9.5));
        if (room(4.6)) onNewPage();
        put(entryName(t), M, paper.y, { size: 9, bold: true, color: GREY });
        lines.forEach((text) => {
          paper.y += 4.6;
          if (room(0)) onNewPage();
          put(text, M, paper.y, { size: 9.5 });
        });
        paper.y += 5.8;
        return;
      }
      const title = wrap(entryName(t), CW - 42, 10);
      const note = wrap(noteOf(t), CW - 42, 9);
      if (room((title.length - 1) * 4.6 + note.length * 4.3)) onNewPage();
      put(`${isIncome(t) ? '+' : ''}${rupees(amountOf(t))}`, R, paper.y, { bold: isIncome(t), color: isIncome(t) ? GREEN : INK, align: 'right', width: 40 });
      title.forEach((text, i) => put(text, M, paper.y + i * 4.6, { width: CW - 42 }));
      paper.y += (title.length - 1) * 4.6;
      note.forEach((text) => {
        paper.y += 4.3;
        put(text, M, paper.y, { size: 9, color: GREY, width: CW - 42 });
      });
      paper.y += 5.4;
    });
  };

  /** The footer of every page. */
  const finish = () => {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i += 1) {
      doc.setPage(i);
      put('Made with care by Revanthvenkat Pasupuleti', M, H - 7, { size: 8, color: GREY, width: 95 });
      put(`${i} of ${pages}`, R, H - 7, { size: 8, color: GREY, align: 'right' });
    }
  };

  return Object.assign(paper, { put, wrap, widthOf, block, line, room, heading, path, key, entryRows, finish });
};
