// The materials of the app's look: a bahi khata, the red cloth account book of Indian shops. Its cover is red cloth
// with wavy white stitches, and its white pages are folded, not ruled, to keep the columns. The rest of the look
// (colours, typefaces, buttons) is in theme.js, and the PDFs have the same colours in utils/reportPaper.js.

const svg = (width, height, content) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`)}")`;

export const RED = '#9E1B1E';
export const DEEP_RED = '#74101A';
export const PAPER = '#FFFDFA';
export const GROUND = '#F6ECE8';
export const INK = '#2B1714';
export const SOFT_INK = '#6B544E';
export const RULE = 'rgba(122, 28, 28, 0.16)';
export const GOLD = '#F2B632';
// Spent and earned side by side in a chart: checked to stay apart for colour-blind eyes.
export const SPENT = '#B3261E';
export const EARNED = '#0E8A6A';

/** For titles and large amounts. theme.js loads it. */
export const DISPLAY = '"Rozha One", "Noto Serif Telugu", Georgia, serif';

/** Gold thread and gold foil on the cloth. */
export const FOIL = '#EDBE58';

/** The height of the woven border. */
export const BORDER = 26;

/** Cloth, for the cover, the top of the app and the head of a window: woven, lit from above and darker at the sides. The weave is a picture and not a gradient, because html2canvas knows no repeating one. */
export const cloth = {
  backgroundColor: RED,
  backgroundImage: [
    'radial-gradient(120% 90% at 50% 0%, rgba(255, 112, 84, 0.30), transparent 60%)',
    'linear-gradient(90deg, rgba(60, 4, 10, 0.46), transparent 16%, transparent 84%, rgba(60, 4, 10, 0.46))',
    svg(6, 6, '<path d="M0 .5h3M3 3.5h3" stroke="#ffd9c4" stroke-opacity=".13"/><path d="M.5 3v3M3.5 0v3" stroke="#2a0004" stroke-opacity=".2"/>'),
  ].join(', '),
  color: '#FFF9F3',
};
/** Quieter words on cloth. */
export const ON_CLOTH = '#F6D9CF';

// From above: a string of pearls between two gold threads, white stitches, and the small temples of a sari border.
const pearls = (y) => [3.5, 10.5, 17.5, 24.5].map((x) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#FFF4DF" stroke="#A8660B" stroke-width=".35"/>`).join('');
const temples = (y) => `<path d="M0 ${y}h7l-3.5 5.5zM7 ${y}h7l-3.5 5.5zM14 ${y}h7l-3.5 5.5zM21 ${y}h7l-3.5 5.5z" fill="${FOIL}"/>`;
const border = (color) => svg(28, BORDER, `<path d="M0 .6h28M0 7h28M0 18.5h28" stroke="${FOIL}" stroke-width="1"/>${pearls(3.8)}<path d="M2 14.6Q7 10.6 12 14.6M16 11.7Q21 15.7 26 11.7" fill="none" stroke="${color}" stroke-width="1.7" stroke-linecap="round"/>${temples(19.5)}`);

/** The woven border of the cloth, as wide as its box. */
export const stitches = (color = '#FFF3E8') => ({
  height: BORDER, backgroundImage: border(color), backgroundRepeat: 'repeat-x', backgroundPosition: 'center', backgroundSize: `28px ${BORDER}px`,
});

/** A row of cloth scallops with gold edges that hangs below something, as over the door of a palace. */
export const valance = {
  content: '""', position: 'absolute', left: 0, right: 0, top: '100%', height: 15, pointerEvents: 'none',
  backgroundImage: svg(28, 15, `<path d="M0 0H28Q27 9 14 10.5Q1 9 0 0Z" fill="${DEEP_RED}" stroke="${FOIL}" stroke-width="1.1"/><path d="M4.5 1.5Q7 6 14 7Q21 6 23.5 1.5" fill="none" stroke="${FOIL}" stroke-opacity=".6" stroke-width=".7"/><circle cx="14" cy="12.4" r="1.9" fill="#FFF4DF" stroke="#A8660B" stroke-width=".5"/>`),
  backgroundRepeat: 'repeat-x', backgroundPosition: 'center top',
};

/** The border along the lower edge of something. It needs a position of its own, such as relative. */
export const stitchedEdge = (color) => ({ content: '""', position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'none', ...stitches(color) });

const petals = (count, from, to, width, turn = 0) => Array.from({ length: count }, (_, i) => `<path transform="rotate(${(360 / count) * (i + turn)})" d="M0 ${-from}C${width} ${-(from + (to - from) * 0.35)} ${width * 0.75} ${-(from + (to - from) * 0.75)} 0 ${-to}C${-width * 0.75} ${-(from + (to - from) * 0.75)} ${-width} ${-(from + (to - from) * 0.35)} 0 ${-from}Z"/>`).join('');
const dots = (count, at, r) => Array.from({ length: count }, (_, i) => `<circle transform="rotate(${(360 / count) * i})" cy="${-at}" r="${r}"/>`).join('');
const lotus = `<g fill="none" stroke="${FOIL}" stroke-width=".8">${petals(8, 8, 30, 8)}${petals(8, 14, 38, 8, 0.5)}${petals(16, 40, 64, 7.5)}${petals(16, 50, 78, 7, 0.5)}${petals(24, 80, 100, 6.5)}<circle r="6"/><circle r="39.5"/><circle r="79"/><circle r="104"/><circle r="107"/></g><g fill="${FOIL}">${dots(16, 71, 1)}${dots(48, 111.5, 1)}<circle r="2.5"/></g>`;

/** A lotus pressed into the cloth in gold, behind the words. `at` is its place, `size` its width. It needs a box with a position of its own. */
export const emboss = (at = '50% 42%', size = 250, opacity = 0.26) => ({
  content: '""', position: 'absolute', inset: 0, pointerEvents: 'none', opacity,
  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-114 -114 228 228">${lotus}</svg>`)}")`, backgroundRepeat: 'no-repeat', backgroundPosition: at, backgroundSize: `${size}px ${size}px`,
});

const corner = '<path d="M1 30V13A12 12 0 0 0 13 1H30M4.5 30V16.5A12 12 0 0 0 16.5 4.5H30"/><path d="M2 9.5C2 5.5 5.5 2 9.5 2C9.5 6 6 9.5 2 9.5Z" fill="COLOR"/><path d="M9 21C6.5 14 11 9 16 9.5C20.5 10 20.5 16 16.5 16C13.5 16 13.5 12.8 15.7 13" stroke-width=".9"/><circle cx="9.3" cy="23.5" r="1" fill="COLOR"/><circle cx="23.5" cy="9.3" r="1" fill="COLOR"/><path d="M20 9.300H22M9.3 20V21.5" stroke-width=".8"/>';
/** A frame of gold foil with a leaf in every corner, `inset` this far from the edge. */
export const frame = (inset = 7, color = FOIL) => ({
  position: 'absolute', inset, pointerEvents: 'none', border: '30px solid transparent',
  borderImage: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="90" height="90"><g fill="none" stroke="${color}" stroke-width="1">${[0, 90, 180, 270].map((turn) => `<g transform="rotate(${turn} 45 45)">${corner.replace('COLOR', color)}<path d="M30 1H60M30 4.5H60"/></g>`).join('')}</g></svg>`)}") 30 stretch`,
});

/** Large words in gold foil. */
export const foil = {
  color: '#FFE9BE', // for a browser that can't fill letters with a picture
  '@supports (background-clip: text) or (-webkit-background-clip: text)': {
    backgroundImage: 'linear-gradient(180deg, #FFF6DC 12%, #F7D27C 48%, #E0A63C 56%, #FFE7AE 86%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', WebkitTextFillColor: 'transparent', filter: 'drop-shadow(0 1px 0 rgba(70, 0, 6, 0.75))',
  },
};

/** The same in one colour, for what html2canvas makes a picture of: it can't fill letters with a gradient. */
export const plainFoil = { color: '#FFE9BE', textShadow: '0 1px 0 rgba(70, 0, 6, 0.55)' };

/** A jewel in a gold setting, for the middle of an edge. */
export const jewel = svg(30, 18, `<path d="M1 9Q7 2 11 6M29 9Q23 2 19 6M1 9Q7 16 11 12M29 9Q23 16 19 12" fill="none" stroke="${FOIL}" stroke-width="1.1"/><circle cx="1.6" cy="9" r="1.4" fill="#FFF4DF"/><circle cx="28.4" cy="9" r="1.4" fill="#FFF4DF"/><path d="M15 1.500L22 9L15 16.500L8 9Z" fill="${FOIL}" stroke="#8A520A" stroke-width=".6"/><path d="M15 4.300L19.4 9L15 13.700L10.6 9Z" fill="#0E7A5E"/><path d="M15 4.300L19.4 9H10.600Z" fill="#3DB08F"/>`);

/** A crease in the paper, from top to bottom, `at` this far from the left. */
export const fold = (at) => `linear-gradient(90deg, transparent calc(${at} - 9px), rgba(116, 40, 26, 0.07) calc(${at} - 1px), rgba(255, 255, 255, 0.9) calc(${at}), transparent calc(${at} + 5px))`;

/** The double red line at the left of an account book, `at` this far from the edge. */
export const margin = (at) => `linear-gradient(90deg, transparent ${at}px, rgba(158, 27, 30, 0.38) ${at}px, rgba(158, 27, 30, 0.38) ${at + 1}px, transparent ${at + 1}px, transparent ${at + 3}px, rgba(158, 27, 30, 0.38) ${at + 3}px, rgba(158, 27, 30, 0.38) ${at + 4}px, transparent ${at + 4}px)`;

/** The table under the book: a block print so light that it is felt more than seen. */
export const table = svg(72, 72, `<g fill="none" stroke="${RED}" stroke-opacity=".075" stroke-width=".9"><g transform="translate(18 18)">${petals(8, 2, 9, 3.2)}</g><g transform="translate(54 54)">${petals(8, 2, 9, 3.2)}</g></g><g fill="${RED}" fill-opacity=".08"><circle cx="54" cy="18" r="1.4"/><circle cx="18" cy="54" r="1.4"/></g>`);

export const fibres = svg(140, 140, '<g fill="none" stroke="#8a5a3c" stroke-opacity=".08" stroke-width=".7" stroke-linecap="round"><path d="M12 20q6-4 11 1M70 9q3 6 9 5M118 34q-5 5-2 10M38 66q8 1 11-4M94 78q5-6 12-3M16 104q3 7 10 6M64 118q7-4 12 1M126 112q-7 1-8 8M52 34l5 3M104 128l6-2M30 132l4-4M82 48l2 6"/></g>');

const inCorner = (turn, drawing) => svg(54, 54, `<g transform="rotate(${turn} 27 27)" fill="none" stroke="#B97A1E" stroke-width=".9" stroke-linecap="round">${drawing}</g>`);
const atCorners = (drawing) => ({ backgroundImage: `${inCorner(270, drawing)}, ${inCorner(180, drawing)}, ${fibres}`, backgroundPosition: '4px calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), 0 0', backgroundRepeat: 'no-repeat, no-repeat, repeat' });
/** Handmade paper with gold corners, narrow enough to leave the words alone. */
export const paper = atCorners('<g stroke-opacity=".7"><path d="M1 44V13A12 12 0 0 0 13 1H44M4.5 34V15.5A11 11 0 0 0 15.5 4.5H34"/><path d="M1.5 9Q1.5 1.5 9 1.5Q9 9 1.5 9Z" fill="#EDBE58" fill-opacity=".8"/><path d="M4.5 38v1M38 4.5h1" stroke-width="2.4"/></g>');
/** The same with a gold flower in the corners, for a page with room there. */
export const flowerPaper = atCorners('<g stroke-opacity=".55"><path d="M4 50V16Q4 4 16 4H50M8 46V20Q8 8 20 8H46"/><path d="M12 30Q11 14 26 12Q32 13 29 18Q25 21 23 17"/><g fill="#EDBE58" fill-opacity=".45"><path d="M12 30Q17 25 13 20Q9 25 12 30ZM30 12Q25 17 20 13Q25 9 30 12Z"/></g></g>');

/** The gilded edges of the sheets below a page. */
const sheets = '0 3px 0 -1px #FBEBC4, 0 4px 0 -1px rgba(168, 102, 11, 0.55), 0 7px 0 -3px #F3D894, 0 8px 0 -3px rgba(168, 102, 11, 0.50), 0 18px 28px -14px rgba(80, 20, 16, 0.50)';
/** A page: gilt-edged paper with more sheets of the book under it. */
export const page = { backgroundColor: PAPER, ...paper, border: '1px solid rgba(190, 128, 36, 0.55)', borderRadius: '10px', boxShadow: `inset 0 0 24px rgba(196, 146, 96, 0.16), ${sheets}` };

/** Gold silk with a woven pattern of flowers, for the heads on paper. */
export const silk = { backgroundColor: '#FAE7B8', backgroundImage: `${svg(36, 20, `<g fill="none" stroke="#A8660B" stroke-opacity=".15" stroke-width=".8"><g transform="translate(9 10)">${petals(6, 1.5, 6.5, 2.4)}</g><g transform="translate(27 0)">${petals(6, 1.5, 6.5, 2.4)}</g><g transform="translate(27 20)">${petals(6, 1.5, 6.5, 2.4)}</g></g>`)}, linear-gradient(180deg, #FFF3D2, #F6DB9B)` };

/** How everything moves: off at once, and gently into its place. */
export const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/** The head of a card: a gold leaf, its title, and the red and gold rules of the book. */
export const headRule = { ...silk, borderBottom: `2px solid ${RED}`, boxShadow: `0 1px 0 ${FOIL}, 0 3px 0 rgba(158, 27, 30, 0.35)` };
const bud = svg(22, 22, `<g transform="translate(11 11)" fill="${GOLD}" stroke="#A8660B" stroke-width=".7">${petals(8, 2.2, 10, 3.4)}<circle r="2" fill="${RED}"/></g>`);
export const titleMark = { content: '""', display: 'inline-block', width: 22, height: 22, marginRight: '9px', verticalAlign: '-4px', background: `${bud} center / 22px no-repeat` };
export const cardHead = { margin: '-16px -16px 16px', padding: '11px 16px 9px', ...headRule };
/** After the title of a page: a gold line that runs out, with a bud at its start. */
export const flourish = { content: '""', flex: 1, minWidth: 24, height: 22, marginLeft: '12px', background: `${bud} left center / 18px no-repeat, linear-gradient(90deg, transparent 24px, rgba(168, 102, 11, 0.75) 24px, transparent) center / 100% 1px no-repeat` };
