import { jsPDF } from 'jspdf';
import { amountOf, entryName, isIncome, isNote, rupees } from './monthReport';
import { bold as boldFont, display as displayFont, regular as regularFont } from './reportFont';

// The paper that the PDFs of a month and of a day are drawn on: the font, Telugu, page breaks and the footer.

// The colours are those of src/khata.js.
export const INK = [43, 23, 20];
export const GREY = [107, 84, 78];
export const SOFT = [248, 238, 234];
export const LINE = [232, 214, 208];
export const RED = [158, 27, 30];
export const GREEN = [14, 138, 106];
export const PALE_AMBER = [253, 240, 208];
export const AMBER = [214, 150, 20];
export const WHITE = [255, 255, 255];
export const ON_CLOTH = [246, 217, 207];
export const FOIL = [237, 190, 88];
export const FOIL_TEXT = [255, 233, 190];

const MM = 25.4 / 72; // one point in millimetres
const SHARP = 4; // pixels per point for text drawn as a picture

export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

// The font of the PDF knows western letters and the rupee sign. Telugu, Hindi and emoji are drawn by the phone.
const needsPicture = (text) => /[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20B9]/.test(text);

const pictureFont = (size, bold) => `${bold ? 'bold ' : ''}${size * SHARP}px sans-serif`;

/** The fonts of the app: 'report' for everything, and 'display' for titles and large amounts. */
export const addFonts = (doc) => {
  [['report', 'normal', regularFont], ['report', 'bold', boldFont], ['display', 'normal', displayFont]].forEach(([font, style, data]) => {
    doc.addFileToVFS(`${font}-${style}.ttf`, data);
    doc.addFont(`${font}-${style}.ttf`, font, style);
  });
};

/** The red cloth at the top of the first page, over its whole width, with white wavy stitches along its lower edge. */
export const drawCloth = (doc, height) => {
  const wide = doc.internal.pageSize.getWidth();
  doc.setFillColor(...RED);
  doc.rect(0, 0, wide, height, 'F');
  // The threads
  doc.setDrawColor(150, 24, 28);
  doc.setLineWidth(0.12);
  for (let at = 0.5; at < height; at += 1) doc.line(0, at, wide, at);
  // A lotus pressed into the cloth
  const petal = (cx, cy, turn, from, to, width) => {
    const at = (x, y) => [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)];
    const [p, c1, c2, end, c3, c4] = [at(0, -from), at(width, -from - (to - from) * 0.35), at(width * 0.75, -from - (to - from) * 0.75), at(0, -to), at(-width * 0.75, -from - (to - from) * 0.75), at(-width, -from - (to - from) * 0.35)];
    const to2 = (q, o) => [q[0] - o[0], q[1] - o[1]];
    doc.lines([[...to2(c1, p), ...to2(c2, p), ...to2(end, p)], [...to2(c3, end), ...to2(c4, end), ...to2(p, end)]], p[0], p[1], [1, 1], 'S');
  };
  const size = Math.min(height * 0.36, 26);
  const [cx, cy] = [wide - size - 12, height * 0.46];
  doc.setDrawColor(186, 84, 52);
  doc.setLineWidth(0.18);
  [[8, 0.08, 0.3, 0.08, 0], [8, 0.14, 0.38, 0.08, 0.5], [16, 0.42, 0.68, 0.075, 0], [16, 0.52, 0.8, 0.07, 0.5], [24, 0.82, 1, 0.06, 0]].forEach(([count, from, to, width, shift]) => {
    for (let i = 0; i < count; i += 1) petal(cx, cy, ((i + shift) / count) * 2 * Math.PI, from * size, to * size, width * size);
  });
  [0.4, 0.81, 1.04].forEach((r) => doc.circle(cx, cy, r * size, 'S'));
  // A frame of gold foil
  doc.setDrawColor(...FOIL);
  [[3.5, 0.3], [4.6, 0.18]].forEach(([inset, width]) => { doc.setLineWidth(width); doc.roundedRect(inset, inset, wide - 2 * inset, height - 2 * inset - 5, 1.5, 1.5, 'S'); });
  // The border: stitches between two gold threads, and small temples below
  doc.setLineWidth(0.3);
  doc.line(0, height - 6.6, wide, height - 6.6);
  doc.line(0, height - 2.6, wide, height - 2.6);
  doc.setFillColor(...FOIL);
  for (let x = 0; x < wide; x += 2) doc.triangle(x, height - 2.2, x + 2, height - 2.2, x + 1, height - 0.7, 'F');
  doc.setDrawColor(255, 243, 232);
  doc.setLineWidth(0.45);
  doc.setLineCap('round');
  for (let x = 1; x < wide; x += 7.4) {
    doc.lines([[0.9, -1.1, 1.7, -1.1, 2.6, 0]], x, height - 4.2, [1, 1], 'S');
    doc.lines([[0.9, 1.1, 1.7, 1.1, 2.6, 0]], x + 3.7, height - 5, [1, 1], 'S');
  }
};

/**
 * A new PDF and what is needed to draw on it. The page is A5, so that it can be read on a phone without zooming.
 *
 * @param {string} name stands at the top of every page after the first
 */
export const newPaper = (name) => {
  const doc = new jsPDF({ format: 'a5', compress: true });
  addFonts(doc);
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

  // `bold` is false, true, or 'display' for the font of titles and large amounts.
  const setFont = (size, bold) => {
    if (bold === 'display') doc.setFont('display', 'normal');
    else doc.setFont('report', bold ? 'bold' : 'normal');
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

  const line = (at, color = LINE, width = 0.2) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(width);
    doc.line(M, at, R, at);
  };

  /** Goes to a new page if less than `height` is left on this one. True if it did. */
  const room = (height) => {
    if (paper.y + height <= BOTTOM) return false;
    doc.addPage();
    put(name, M, 11, { size: 9, bold: true, color: GREY });
    line(14, RED, 0.4);
    paper.y = TOP;
    return true;
  };

  /** A heading, on the same page as at least `height` of what follows. */
  const heading = (text, height) => {
    paper.y += 7;
    room(8 + height);
    put(text, M, paper.y, { size: 14, bold: 'display' });
    line(paper.y + 2.4, RED, 0.5);
    line(paper.y + 3, FOIL, 0.3);
    paper.y += 8.6;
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

  const cloth = (height) => drawCloth(doc, height);

  return Object.assign(paper, { cloth, put, wrap, widthOf, block, line, room, heading, path, key, entryRows, finish });
};
