import { createTheme } from '@mui/material/styles';
import anek from './fonts/anek.woff2';
import rozha from './fonts/rozha.woff2';
import { DEEP_RED, DISPLAY, EASE, GROUND, INK, PAPER, RED, RULE, SOFT_INK, cloth, page, cardHead, fibres, stitchedEdge, table, titleMark, BORDER, FOIL } from './khata';

// Rozha One for titles and large amounts, Anek for everything else. Both are Indian typefaces with a real rupee sign.
// They come from this site and not from Google, so that they are there without internet too. Telugu and other scripts
// are drawn by the phone. scripts/preload-start.js names both files in index.html.
const TEXT = 'Anek, "Noto Sans Telugu", Roboto, system-ui, sans-serif';

const face = (name, file, more = '') => `@font-face { font-family: "${name}"; ${more} font-weight: 400 900; font-display: swap; src: url(${file}) format("woff2"); }`;
const title = { fontFamily: DISPLAY, fontWeight: 400, letterSpacing: '0.005em' };

const theme = createTheme({
  palette: {
    primary: { main: RED, light: '#C4544F', dark: DEEP_RED, contrastText: '#FFF9F3' },
    secondary: { main: '#2B4C8C', light: '#5C78B0', dark: '#1B3466', contrastText: '#ffffff' },
    // Kumkum, turmeric, leaf and ink: the colours of the trade.
    error: { main: '#BF3A0A', light: '#DD6A3E', dark: '#8F2A05', contrastText: '#ffffff' },
    warning: { main: '#9A6200', light: '#D79A2B', dark: '#704700', contrastText: '#ffffff' },
    success: { main: '#0B6E54', light: '#3E9A80', dark: '#064D3A', contrastText: '#ffffff' },
    info: { main: '#2B4C8C', light: '#5C78B0', dark: '#1B3466', contrastText: '#ffffff' },
    background: { default: GROUND, paper: PAPER },
    text: { primary: INK, secondary: SOFT_INK, disabled: '#A08B85' },
    divider: RULE,
    action: { hover: 'rgba(158, 27, 30, 0.055)', selected: 'rgba(158, 27, 30, 0.10)', active: SOFT_INK },
  },
  // `borderRadius: 4` in a style is 8 pixels then: paper has corners, not curves.
  shape: { borderRadius: 2 },
  typography: {
    fontFamily: TEXT,
    h1: title, h2: title, h3: title, h4: title, h5: title, h6: title,
    button: { textTransform: 'none', fontWeight: 600 },
    subtitle2: { fontWeight: 600 },
  },
  components: {
    MuiCssBaseline: {
      // Anek stands high in its line, so words sat above the middle of a button: its line is moved up a little.
      // Text and not an object, because an object can hold only one @font-face.
      styleOverrides: `
        ${face('Anek', anek, 'ascent-override: 100%; descent-override: 42%; line-gap-override: 0%;')}
        ${face('Rozha One', rozha)}
        body { background-image: ${table}; font-variant-numeric: tabular-nums; -webkit-tap-highlight-color: transparent; }
        ::selection { background-color: rgba(158, 27, 30, 0.2); }
        @keyframes window-up { from { transform: translateY(36px) scale(0.96); } }
        @keyframes grow-up { from { transform: scaleY(0); } }
        @keyframes grow-right { from { transform: scaleX(0); } }
        @keyframes settle { from { opacity: 0; transform: translateY(10px); } }
        @keyframes appear { from { opacity: 0; } }
        @media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation-duration: 1ms !important; animation-delay: 0ms !important; transition-duration: 1ms !important; } }
        :focus-visible { outline-color: ${RED}; }
      `,
    },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' }, rounded: { borderRadius: 8 }, elevation1: page } },
    MuiCard: { styleOverrides: { root: page } },
    // The title of a card has the red rule of the book under it.
    MuiCardContent: { styleOverrides: { root: { '& > .MuiTypography-h6:first-of-type': { ...cardHead, '&::before': titleMark } } } },
    MuiButtonBase: { styleOverrides: { root: { fontFamily: 'inherit' } } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 8, transition: 'background-color 160ms, box-shadow 160ms, transform 160ms', '&:active': { transform: 'scale(0.97)' } },
        // Pressed cloth with a gold thread inside its edge
        containedPrimary: {
          backgroundImage: 'linear-gradient(180deg, #B4272A, #961719)', color: '#FFF6E6', boxShadow: 'inset 0 0 0 1px #7A1016, inset 0 0 0 2.5px rgba(237, 190, 88, 0.75), 0 6px 12px -7px rgba(80, 8, 12, 0.7)',
          '&.Mui-disabled': { backgroundImage: 'none', boxShadow: 'none' },
        },
        sizeSmall: { minHeight: 40 }, // room for a finger
        outlined: { borderColor: 'rgba(168, 102, 11, 0.55)', backgroundColor: '#FFF9EC', boxShadow: 'inset 0 0 0 2px #FFFDFA, 0 3px 6px -4px rgba(80, 20, 16, 0.35)' },
      },
    },
    MuiFab: {
      styleOverrides: {
        root: { transition: `transform 220ms ${EASE}`, '&:active': { transform: 'scale(0.9)' } },
        // A wax seal with a stitched rim.
        primary: {
          backgroundImage: 'radial-gradient(circle at 34% 26%, #C93A34, #9E1B1E 52%, #7A1016)', color: '#FFE9BE', boxShadow: '0 0 0 3px #FFFDFA, 0 0 0 4.5px #EDBE58, 0 8px 16px -4px rgba(80, 8, 12, 0.6)',
          '&::after': { content: '""', position: 'absolute', inset: 4, borderRadius: '50%', border: '1.5px dashed #EDBE58', pointerEvents: 'none' },
        },
      },
    },
    MuiDialog: { styleOverrides: {
      // A window comes up from the hand. It can be used from its first moment on.
      container: { '& > .MuiDialog-paper': { animation: `window-up 280ms ${EASE}` }, '@media (prefers-reduced-motion: reduce)': { '& > .MuiDialog-paper': { animation: 'none' } } }, paper: { borderRadius: 12, border: `2px solid ${FOIL}`, backgroundImage: fibres }, paperFullScreen: { borderRadius: 0, border: 0 } } },
    MuiDialogTitle: { styleOverrides: { root: { // the head of every window is a cover of its own
      ...cloth, position: 'relative', flex: 'none', fontFamily: DISPLAY, fontWeight: 400, padding: `16px 20px ${BORDER + 12}px`, '&::after': stitchedEdge(), '& .MuiIconButton-root': { color: 'inherit' },
    } } },
    MuiDialogContent: { styleOverrides: { root: { '.MuiDialogTitle-root + &': { paddingTop: 20 } } } }, // also so that the label of a first field isn't cut
    MuiBackdrop: { styleOverrides: { root: { backgroundColor: 'rgba(48, 12, 10, 0.55)' }, invisible: { backgroundColor: 'transparent' } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 8, backgroundColor: PAPER }, notchedOutline: { borderColor: 'rgba(168, 102, 11, 0.45)' } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 6, fontWeight: 500 }, outlined: { borderColor: 'rgba(168, 102, 11, 0.5)', backgroundColor: '#FFF9EC' } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiMenu: { styleOverrides: { paper: { borderRadius: 8, border: `1px solid ${FOIL}` } } },
    MuiTab: { styleOverrides: { root: { fontSize: '0.9375rem' } } },
    MuiTabs: { styleOverrides: { indicator: { height: 3 } } },
    MuiLinearProgress: { styleOverrides: { root: { height: 7, borderRadius: 4, backgroundColor: 'rgba(158, 27, 30, 0.12)' }, bar: { borderRadius: 4 } } },
    MuiSkeleton: { styleOverrides: { root: { backgroundColor: 'rgba(190, 128, 36, 0.16)' } } },
    MuiSwitch: { styleOverrides: { switchBase: { '&.Mui-checked + .MuiSwitch-track': { opacity: 0.75 } }, thumb: { border: `1.5px solid ${FOIL}` } } },
    MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: INK, fontSize: '0.75rem' } } },
    MuiAppBar: { defaultProps: { elevation: 0 }, styleOverrides: { colorPrimary: cloth } },
    MuiPickersLayout: { styleOverrides: { root: { backgroundColor: PAPER } } },
    MuiPickersToolbar: { styleOverrides: { root: { ...cloth, '& .MuiTypography-root': { color: 'inherit' } } } },
  },
});

export default theme;
