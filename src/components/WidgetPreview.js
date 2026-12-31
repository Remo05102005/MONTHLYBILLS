import React from 'react';
import { FOIL, RED } from '../khata';
import { keyframes, styled, useTheme } from '@mui/material/styles';
import { expenseCategories } from '../constants/categories';
import { categoryHue, categoryIcons } from './categoryVisuals';

// The four sizes of the phone widget, in Home screen cells.
export const widgetSizes = {
  small: { name: 'Small', columns: 2, rows: 2, about: 'Categories as icons, the amount and Save.' },
  wide: { name: 'Wide', columns: 4, rows: 2, about: 'The boxes on the left, all nine categories on the right.' },
  tall: { name: 'Tall', columns: 2, rows: 4, about: 'Everything in a narrow strip.' },
  large: { name: 'Large', columns: 4, rows: 4, about: 'The biggest buttons, easy to tap.' },
};

// The widget's own colors, which follow the phone's light or dark mode.
const palettes = {
  light: { wallpaper: '#D8BFB2', app: 'rgba(255,255,255,0.38)', ground: '#FFFDFA', box: '#F6ECE8', ink: '#2B1714', soft: '#6B544E', accent: '#9E1B1E', good: '#0B6E54' },
  dark: { wallpaper: '#3B2723', app: 'rgba(255,255,255,0.10)', ground: '#1C1210', box: '#38251F', ink: '#FBF1EC', soft: '#D3BBB2', accent: '#B8272A', good: '#6FDDB4' },
};

// All measures are in the phone's own units; the drawing scales to the space it gets.
const CELL_W = 85.5;
const CELL_H = 96.5;
const GAP = 11;
const MARGIN = 14;
const PAD = 16;
const span = (cells, cell) => cells * cell + (cells - 1) * GAP;
const STAGE_W = span(4, CELL_W) + 2 * MARGIN;
const STAGE_H = span(4, CELL_H) + 2 * MARGIN;

const names = Object.keys(expenseCategories);

const Glyph = ({ x, y, size, color, width = 2, children }) => (
  <g
    transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`}
    fill="none"
    stroke={color}
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </g>
);

const Label = ({ children, ...rest }) => (
  <text textAnchor="middle" dominantBaseline="central" fontWeight="700" {...rest}>{children}</text>
);

const Plate = ({ x, y, w, h, fill }) => <rect x={x} y={y} width={w} height={h} rx={Math.min(13, h * 0.36)} fill={fill} />;

// Lays items out in equal boxes, row by row. A last one that is alone gets the whole row.
const Grid = ({ items, columns, x, y, w, h, gap, children }) => {
  const rows = Math.ceil(items.length / columns);
  const boxW = (w - gap * (columns - 1)) / columns;
  const boxH = (h - gap * (rows - 1)) / rows;
  return items.map((item, i) => (
    <React.Fragment key={item}>
      {children(item, {
        x: x + (i % columns) * (boxW + gap),
        y: y + Math.floor(i / columns) * (boxH + gap),
        w: i === items.length - 1 && items.length % columns === 1 ? w : boxW,
        h: boxH,
      })}
    </React.Fragment>
  ));
};

// The status, online: a green mark with a ring that grows and fades. It stands still for those who want less motion.
const wave = keyframes`
  0% { transform: scale(0.85); opacity: 0.8; }
  75%, 100% { transform: scale(1.4); opacity: 0; }
`;
const Ring = styled('circle')`
  transform-origin: 12px 12px;
  opacity: 0;
  animation: ${wave} 2.4s ease-out infinite;
  @media (prefers-reduced-motion: reduce) { animation: none; }
`;
const Status = ({ box, colors }) => {
  const size = Math.min(box.w, box.h) - 10;
  return (
    <>
      <Plate {...box} fill={colors.box} />
      <Glyph x={box.x + box.w / 2} y={box.y + box.h / 2} size={size} color={colors.ground} width={1.8}>
        <Ring cx={12} cy={12} r={8} stroke={colors.good} strokeWidth={1.4} />
        <circle cx={12} cy={12} r={7} fill={colors.good} stroke="none" />
        <path d="M8.9 12.2l2.1 2.1l4.1 -4.4" />
      </Glyph>
    </>
  );
};

const Widget = ({ size, colors, dark }) => {
  const { columns, rows } = widgetSizes[size];
  const W = span(columns, CELL_W);
  const H = span(rows, CELL_H);
  const inner = W - 2 * PAD;

  // One box of the form.
  const field = (name, value, box) => (
    <>
      <Plate {...box} fill={colors.box} />
      <Label x={box.x + 11} y={box.y + box.h / 2} textAnchor="start" fontSize={12.5} fontWeight="500" fill={colors.soft}>{name}</Label>
      {value && <Label x={box.x + box.w - 11} y={box.y + box.h / 2} textAnchor="end" fontSize={15} fill={colors.ink}>{value}</Label>}
    </>
  );

  // Milk is the chosen one. The icon and the name are centered together.
  const tiles = (look, grid) => (
    <Grid items={names} {...grid}>
      {(name, box) => {
        const chosen = name === 'Milk';
        const x = box.x + box.w / 2;
        const y = box.y + box.h / 2;
        const { icon, text } = look;
        const color = chosen ? '#fff' : `hsl(${categoryHue[name]}, ${dark ? '80%, 75%' : '75%, 36%'})`;
        return (
          <>
            <Plate {...box} fill={chosen ? colors.accent : colors.box} />
            <Glyph x={x} y={text ? y - text * 0.6 : y} size={icon} color={color}>{categoryIcons[name]}</Glyph>
            {text && <Label x={x} y={y + icon * 0.55} fontSize={text} fontWeight="600" fill={chosen ? '#fff' : colors.ink}>{name}</Label>}
          </>
        );
      }}
    </Grid>
  );

  // The last row: the status, then Save.
  const save = ({ x, y, w, h }) => {
    const [statusW, gap] = { small: [40, 4], wide: [40, 5], tall: [44, 6], large: [52, 8] }[size];
    const box = { x: x + statusW + gap, y, w: w - statusW - gap, h };
    return (
      <>
        <Status box={{ x, y, w: statusW, h }} colors={colors} />
        <Plate {...box} fill={colors.accent} />
        <Label x={box.x + box.w / 2} y={box.y + box.h / 2} fontSize={16} fill="#fff">Save</Label>
      </>
    );
  };

  return (
    <>
      {/* The edge of the red cover, its stitches, and the paper with a line of gold foil */}
      <rect width={W} height={H} rx={26} fill={dark ? '#7A1418' : RED} />
      <rect x={2.5} y={2.5} width={W - 5} height={H - 5} rx={23.5} fill="none" stroke="#FFF3E8" strokeDasharray="5 4" />
      <rect x={5.5} y={5.5} width={W - 11} height={H - 11} rx={21} fill={colors.ground} stroke={dark ? '#C99A3C' : FOIL} />
      {size === 'small' && (
        <>
          <Plate x={PAD} y={PAD} w={inner} h={40} fill={colors.box} />
          <Label x={PAD + 12} y={PAD + 20} textAnchor="start" fontSize={19} fill={colors.ink}>₹45</Label>
          <Glyph x={W - PAD - 20} y={PAD + 20} size={17} color={colors.soft}>
            <path d="M4 20l1-5L16 4a2.1 2.1 0 0 1 3 0l1 1a2.1 2.1 0 0 1 0 3L9 19z" />
          </Glyph>
          {tiles({ icon: 19 }, { columns: 3, x: PAD, y: 61, w: inner, h: 85, gap: 4 })}
          {save({ x: PAD, y: 151, w: inner, h: 37 })}
        </>
      )}
      {size === 'wide' && (
        <>
          {field('Category', 'Milk', { x: PAD, y: 16, w: 130, h: 38 })}
          {field('Amount', '₹45', { x: PAD, y: 60, w: 130, h: 38 })}
          {field('Note', '', { x: PAD, y: 104, w: 130, h: 38 })}
          {save({ x: PAD, y: 148, w: 130, h: 40 })}
          {tiles({ icon: 22, text: 11 }, { columns: 3, x: 154, y: PAD, w: W - 154 - PAD, h: H - 2 * PAD, gap: 5 })}
        </>
      )}
      {size === 'tall' && (
        <>
          {field('Category', 'Milk', { x: PAD, y: 16, w: inner, h: 36 })}
          {tiles({ icon: 18, text: 11.5 }, { columns: 2, x: PAD, y: 58, w: inner, h: 215, gap: 5 })}
          {field('Amount', '₹45', { x: PAD, y: 279, w: inner, h: 36 })}
          {field('Note', '', { x: PAD, y: 321, w: inner, h: 36 })}
          {save({ x: PAD, y: 363, w: inner, h: 40 })}
        </>
      )}
      {size === 'large' && (
        <>
          {field('Category', 'Milk', { x: PAD, y: 16, w: inner, h: 42 })}
          {tiles({ icon: 28, text: 13.5 }, { columns: 3, x: PAD, y: 66, w: inner, h: 233, gap: 6 })}
          {field('Amount', '₹45', { x: PAD, y: 307, w: 168, h: 42 })}
          {field('Note', '', { x: PAD + 174, y: 307, w: 168, h: 42 })}
          {save({ x: PAD, y: 357, w: inner, h: 46 })}
        </>
      )}
    </>
  );
};

/** The widget on a Home screen of 4 by 4 cells, so that the sizes can be compared. */
export default function WidgetPreview({ size }) {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const colors = palettes[dark ? 'dark' : 'light'];
  const { name, columns, rows } = widgetSizes[size];
  const freeCells = Array.from({ length: 16 }, (_, i) => [i % 4, Math.floor(i / 4)])
    .filter(([column, row]) => column >= columns || row >= rows);

  return (
    <svg
      viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
      role="img"
      aria-label={`${name} widget on a Home screen, ${columns} by ${rows} cells`}
      fontFamily={theme.typography.fontFamily}
      style={{ display: 'block', width: '100%', height: 'auto', borderRadius: 24, background: colors.wallpaper }}
    >
      {freeCells.map(([column, row]) => (
        <rect
          key={`${column}-${row}`}
          x={MARGIN + column * (CELL_W + GAP) + (CELL_W - 54) / 2}
          y={MARGIN + row * (CELL_H + GAP) + (CELL_H - 54) / 2}
          width={54}
          height={54}
          rx={17}
          fill={colors.app}
        />
      ))}
      <g transform={`translate(${MARGIN} ${MARGIN})`}>
        <Widget size={size} colors={colors} dark={dark} />
      </g>
    </svg>
  );
}
