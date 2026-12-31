import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, ButtonBase, IconButton, Typography } from '@mui/material';
import { ChevronLeft as BackIcon, ChevronRight as NextIcon, ExpandMore as PickIcon, Close as CloseIcon } from '@mui/icons-material';
import { format, isToday, parseISO } from 'date-fns';
import { BORDER, DEEP_RED, DISPLAY, EASE, FOIL, INK, ON_CLOTH, PAPER, cloth, emboss, flowerPaper, foil, margin, silk, stitches, titleMark } from '../../khata';
import { bookPages } from '../../core/bookPages';
import { countText, isIncome, isNote } from '../../utils/monthReport';
import { categoryIcons, categorySeal } from '../categoryVisuals';
import { haptic } from '../addExpense/touch';
import Loader from '../Loader';
import { EmptyPage } from '../Pictures';

const rupees = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
const GUTTER = 54;
const TURN = 520; // milliseconds

const leaf = { color: INK, backgroundColor: PAPER, ...flowerPaper, borderRadius: '3px 10px 10px 3px', boxShadow: 'inset 16px 0 18px -14px rgba(80, 20, 16, 0.45), inset 0 0 26px rgba(196, 146, 96, 0.18)' };

const Sum = ({ label, value, color }) => (
  <Box sx={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Typography sx={{ fontFamily: DISPLAY, fontSize: '1.25rem', lineHeight: 1.25, color, overflowWrap: 'anywhere' }}>{value}</Typography>
  </Box>
);

const Entry = ({ entry, onOpen }) => {
  const note = isNote(entry);
  const income = isIncome(entry);
  return (
    <ButtonBase
      component="li"
      role="button"
      onClick={() => onOpen(entry)}
      sx={{ display: 'grid', gridTemplateColumns: `${GUTTER}px minmax(0, 1fr) auto`, alignItems: 'start', textAlign: 'left', minHeight: 60, py: 1.25, pr: 1.75, borderBottom: '1px solid', borderColor: 'divider' }}
    >
      <Box
        aria-hidden
        style={note ? undefined : categorySeal(entry.category)}
        sx={{ justifySelf: 'center', width: 36, height: 36, p: '6px', boxSizing: 'border-box', borderRadius: '50%', border: '1px solid', borderColor: '#E5C678', bgcolor: '#FDF1D3', color: 'warning.main', '& svg': { display: 'block', width: 22, height: 22, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } }}
      >
        <svg viewBox="0 0 24 24">{note ? <path d="M5 4h14v16H5zM8 9h8M8 13h8M8 17h5" /> : categoryIcons[entry.category] || categoryIcons.Others}</svg>
      </Box>
      <Box sx={{ pl: 1.75, pt: '6px', minWidth: 0, gridColumn: note ? '2 / -1' : undefined }}>
        {!note && <Typography sx={{ fontWeight: 700, lineHeight: 1.35, overflowWrap: 'anywhere' }}>{entry.subCategory ? `${entry.category} - ${entry.subCategory}` : entry.category}</Typography>}
        {entry.description && <Typography variant={note ? 'body1' : 'body2'} color={note ? 'text.primary' : 'text.secondary'} sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{entry.description}</Typography>}
        <Typography variant="caption" color="text.secondary">{format(new Date(entry.date), 'h:mm a')}</Typography>
      </Box>
      {!note && <Typography sx={{ pl: 1, pt: '3px', maxWidth: 150, fontFamily: DISPLAY, fontSize: '1.1875rem', textAlign: 'right', overflowWrap: 'anywhere', color: income ? 'success.main' : 'text.primary' }}>{income && '+'}{rupees(entry.amount)}</Typography>}
    </ButtonBase>
  );
};

/** One day of the diary. */
const Leaf = memo(({ day, of, onOpen, onAdd }) => {
  const date = parseISO(day.date);
  return (
    <>
      <Box sx={{ ...silk, display: 'flex', alignItems: 'center', gap: 1.75, px: 2, pt: 1.5, pb: 1.25, borderRadius: '3px 10px 0 0', borderBottom: '2px solid', borderColor: 'primary.main', boxShadow: `0 1px 0 ${FOIL}` }}>
        <Typography component="div" sx={{ fontFamily: DISPLAY, fontSize: '3.5rem', lineHeight: 1, color: 'primary.main', minWidth: 62, textAlign: 'center' }}>{format(date, 'd')}</Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h5" component="h2" sx={{ lineHeight: 1.2 }}>{format(date, 'EEEE')}</Typography>
          <Typography variant="body2" color="text.secondary">{isToday(date) ? 'Today, ' : ''}{format(date, 'd MMMM yyyy')}</Typography>
        </Box>
      </Box>
      {day.transactions.length > 0 ? (
        <Box component="ul" aria-label="Entries of this day" sx={{ listStyle: 'none', m: 0, p: 0, flex: 1, backgroundImage: margin(GUTTER) }}>
          {day.transactions.map((entry) => <Entry key={entry.id} entry={entry} onOpen={onOpen} />)}
        </Box>
      ) : (
        <Box sx={{ flex: 1, display: 'grid', placeContent: 'center', justifyItems: 'center', textAlign: 'center', px: 3, py: 4, gap: 0.5 }}>
          <EmptyPage size={92} />
          <Typography variant="h6" component="p">Nothing written on this day</Typography>
        </Box>
      )}
      <Box sx={{ px: 2, pt: 1.5, pb: 2 }}>
        <Box aria-hidden sx={{ display: 'flex', mb: 1, alignItems: 'center', gap: 1.25 }}>
          <Box sx={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, transparent, #A8660B)' }} />
          <Box sx={{ ...titleMark, content: undefined, marginRight: 0 }} />
          <Box sx={{ flex: 1, height: '1px', background: 'linear-gradient(270deg, transparent, #A8660B)' }} />
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Sum label="Spent" value={rupees(day.dayExpense)} color="primary.main" />
          {day.dayIncome > 0 && <Sum label="Earned" value={rupees(day.dayIncome)} color="success.main" />}
          <Sum label="Spent this month" value={rupees(day.spentSoFar)} />
        </Box>
        <Box sx={{ mt: 1.5, display: 'grid', justifyItems: 'center', gap: 0.75 }}>
          <Button variant="outlined" onClick={() => onAdd(date)} sx={{ minHeight: 44 }}>Write on this day</Button>
          <Typography variant="body2" color="text.secondary">Page {date.getDate()} of {of}</Typography>
        </Box>
      </Box>
    </>
  );
});

/**
 * Home in book mode: the month as a katha, one day on each page. A swipe, the arrows or a day above the page turn it,
 * and after the last page comes the next month.
 */
const KathaBook = ({ month, days, isKnown, loading, day: number, onDay, onStep, onPickMonth, onOpen, onAdd, onClose }) => {
  const pages = useMemo(() => bookPages(days, month), [days, month]);
  const at = Math.min(Math.max(number, 1), pages.length);
  const page = pages[at - 1];
  // The page that is on its way: it lies over the new one and turns around the spine of the book.
  const [turning, setTurning] = useState(null); // { page, of, forward }
  const strip = useRef(null);
  const touch = useRef(null);

  useEffect(() => {
    if (!turning) return undefined;
    const timer = setTimeout(() => setTurning(null), TURN);
    return () => clearTimeout(timer);
  }, [turning]);

  // The day in the row above the page stays in the middle of it.
  useLayoutEffect(() => {
    const row = strip.current;
    const chosen = row?.querySelector('[aria-current]');
    if (chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  }, [at, pages.length]);

  const go = (to) => {
    if (to === at) return;
    haptic();
    if (to < 1) { onStep(-1, 31); return; } // the last page of the month before
    if (to > pages.length) { onStep(1, 1); return; }
    const forward = to > at;
    if (isKnown) setTurning({ page: forward ? page : pages[to - 1], of: pages.length, forward, key: `${at}-${to}` });
    onDay(to);
  };

  const begin = (e) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
  const end = (e) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const x = e.changedTouches[0].clientX - from.x;
    const y = e.changedTouches[0].clientY - from.y;
    if (Math.abs(x) > 48 && Math.abs(x) > 1.6 * Math.abs(y)) go(at + (x < 0 ? 1 : -1));
  };
  const keys = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); go(at + step); }
  };

  const arrow = { color: 'inherit', width: 48, height: 48, flex: 'none' };
  return (
    <Box component="section" aria-label="Katha book" sx={{ maxWidth: 640, mx: 'auto' }}>
      {/* The cover lies open: its red cloth shows around the page */}
      <Box sx={{ ...cloth, position: 'relative', borderRadius: '12px', animation: `settle 320ms ${EASE}`, pb: '14px', boxShadow: `inset 0 0 0 1.5px ${FOIL}, 0 18px 30px -14px rgba(80, 20, 16, 0.65)`, '&::before': { ...emboss('50% 0%', 220, 0.22), bottom: 'auto', height: 130 } }}>
        <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 0.5, pt: 0.75 }}>
          <Button onClick={onClose} startIcon={<CloseIcon />} sx={{ color: ON_CLOTH, minHeight: 44, px: 1.5, whiteSpace: 'nowrap' }}>Close book</Button>
          <ButtonBase onClick={onPickMonth} aria-label={`${format(month, 'MMMM yyyy')}, choose a month`} sx={{ height: 44, px: 1.5, gap: 0.5, borderRadius: 2, whiteSpace: 'nowrap' }}>
            <Box component="span" sx={{ fontFamily: DISPLAY, fontSize: '1.1875rem', ...foil }}>{format(month, 'MMM yyyy')}</Box>
            <PickIcon fontSize="small" sx={{ color: FOIL }} />
          </ButtonBase>
        </Box>
        <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <IconButton onClick={() => go(at - 1)} aria-label="Day before" sx={arrow}><BackIcon /></IconButton>
          <Box ref={strip} role="group" aria-label="Days" sx={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex', gap: '2px', overflowX: 'auto', overscrollBehaviorX: 'contain', scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
            {pages.map((p, i) => (
              <ButtonBase
                key={p.date}
                onClick={() => go(i + 1)}
                aria-current={i + 1 === at ? 'date' : undefined}
                aria-label={`${format(parseISO(p.date), 'd MMMM')}, ${p.transactions.length ? countText(p.transactions) : 'empty'}`}
                sx={{
                  flex: '0 0 40px', height: 48, borderRadius: '8px', flexDirection: 'column', fontWeight: 600, fontSize: '1rem', color: ON_CLOTH,
                  '&::after': { content: '""', width: 5, height: 5, mt: '2px', borderRadius: '50%', bgcolor: p.transactions.length ? FOIL : 'transparent' },
                  '&[aria-current]': { color: DEEP_RED, fontWeight: 700, backgroundImage: 'linear-gradient(180deg, #FFF0C4, #EDBE58 60%, #D79A2B)', '&::after': { bgcolor: p.transactions.length ? DEEP_RED : 'transparent' } },
                }}
              >
                {i + 1}
              </ButtonBase>
            ))}
          </Box>
          <IconButton onClick={() => go(at + 1)} aria-label="Next day" sx={arrow}><NextIcon /></IconButton>
        </Box>
        <Box aria-hidden sx={{ ...stitches(), height: BORDER, mb: 1 }} />
        <Box
          onTouchStart={begin} onTouchEnd={end} onKeyDown={keys}
          sx={{
            position: 'relative', ml: '10px', mr: '16px', perspective: '1500px', touchAction: 'pan-y pinch-zoom',
            // The sheets that are still to come
            '&::before': { content: '""', position: 'absolute', top: 3, bottom: 3, left: 0, right: -6, borderRadius: '3px 10px 10px 3px', background: 'repeating-linear-gradient(90deg, #F3D894 0 1px, #FFF6E2 1px 3px)', boxShadow: '0 3px 8px rgba(40, 0, 4, 0.5)' },
          }}
        >
          <Box sx={{ ...leaf, position: 'relative', display: 'flex', flexDirection: 'column', minHeight: { xs: 'max(430px, calc(100dvh - 390px))', sm: 560 } }}>
            {isKnown
              ? <Leaf key={page.date} day={page} of={pages.length} onOpen={onOpen} onAdd={onAdd} />
              : <Box role="status" aria-label="Loading" sx={{ flex: 1, display: 'grid', placeItems: 'center' }}>{loading && <Loader />}</Box>}
          </Box>
          {turning && (
            <Box
              key={turning.key}
              aria-hidden
              sx={{
                ...leaf, position: 'absolute', inset: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', pointerEvents: 'none', transformOrigin: 'left center', backfaceVisibility: 'hidden', willChange: 'transform',
                animation: `${turning.forward ? 'leaf-out' : 'leaf-in'} ${TURN}ms cubic-bezier(0.45, 0.05, 0.35, 1) both`,
                '@keyframes leaf-out': { from: { transform: 'rotateY(0deg)' }, to: { transform: 'rotateY(-105deg)' } },
                '@keyframes leaf-in': { from: { transform: 'rotateY(-105deg)' }, to: { transform: 'rotateY(0deg)' } },
                // The light on the paper changes as it lifts
                '&::after': { content: '""', position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(60, 20, 10, 0.05), rgba(60, 20, 10, 0.4))', animation: `${turning.forward ? 'leaf-dark' : 'leaf-light'} ${TURN}ms ease both` },
                '@keyframes leaf-dark': { from: { opacity: 0 }, to: { opacity: 1 } },
                '@keyframes leaf-light': { from: { opacity: 1 }, to: { opacity: 0 } },
                '@media (prefers-reduced-motion: reduce)': { display: 'none' },
              }}
            >
              <Leaf day={turning.page} of={turning.of} onOpen={onOpen} onAdd={onAdd} />
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
};

export default KathaBook;
