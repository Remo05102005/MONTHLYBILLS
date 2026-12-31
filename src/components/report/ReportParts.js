import React, { useState } from 'react';
import { format, getDay, startOfMonth } from 'date-fns';
import { Box, Button, ButtonBase, Paper, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { DISPLAY, EARNED, ON_CLOTH, SPENT, foil, fold, headRule, page, titleMark } from '../../khata';
import Cover from '../Cover';
import {
  averageText, comparisonText, diaryOf, diaryText, entriesPerDay, entryName, isIncome, isNote, keyFigures, largestExpenses, moreOrLess, rupees, shortAmount, spentPerDay, totalsSoFar, usedText,
} from '../../utils/monthReport';

// The parts of the monthly report. The charts are plain boxes and lines, so the page needs no chart library.

const small = { fontSize: '0.75rem', lineHeight: 1.4 };

export function Section({ title, note, children }) {
  return (
    <Paper component="section" aria-label={title} sx={{ mb: 2, overflow: 'hidden' }}>
      <Box sx={{ px: { xs: 2, sm: 3 }, py: 1.25, ...headRule }}>
        <Typography variant="h6" component="h2" sx={{ lineHeight: 1.3, '&::before': titleMark }}>{title}</Typography>
        {note && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{note}</Typography>}
      </Box>
      <Box sx={{ px: { xs: 2, sm: 3 }, pt: 1.75, pb: 2 }}>{children}</Box>
    </Paper>
  );
}

/** The answer first: spent, more or less than before, and what is left. `head` is the month; without a report it stands alone. */
export function Summary({ report, head }) {
  if (!report) return <Cover cover={head} />;
  const { spent, earned, saved, change, biggest, running } = report;
  const same = change === null || Math.abs(change) < 1;
  const used = usedText(report);
  const column = { flex: 1, minWidth: 0, px: 2 };
  const sum = { fontFamily: DISPLAY, fontSize: '1.375rem', lineHeight: 1.3, overflowWrap: 'anywhere' };
  return (
    <Cover
      cover={(
        <>
          {head}
          <Box sx={{ px: 2, pb: 1.5, textAlign: 'center' }}>
            <Typography variant="body2" sx={{ color: ON_CLOTH }}>{running ? 'Spent so far' : 'Spent'}</Typography>
            <Typography component="p" sx={{ fontFamily: DISPLAY, ...foil, fontSize: { xs: '3rem', sm: '3.5rem' }, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{rupees(spent)}</Typography>
            <Typography sx={{ fontWeight: 600, color: same ? ON_CLOTH : change > 0 ? '#FFD48A' : '#BDEBD0' }}>{comparisonText(report)}</Typography>
            {biggest && (
              <Typography variant="body2" sx={{ color: ON_CLOTH, overflowWrap: 'anywhere' }}>Biggest change: {biggest.name}, {moreOrLess(biggest.change)}</Typography>
            )}
          </Box>
        </>
      )}
    >
      <Box sx={{ display: 'flex', py: 1.75, ...(earned > 0 && { backgroundImage: fold('50%') }) }}>
        <Box sx={column}>
          <Typography variant="body2" color="text.secondary">Earned</Typography>
          <Typography sx={{ ...sum, color: earned > 0 ? 'success.main' : 'text.primary' }}>{earned > 0 ? rupees(earned) : 'Not recorded'}</Typography>
        </Box>
        {earned > 0 && (
          <Box sx={column}>
            <Typography variant="body2" color="text.secondary">{saved < 0 ? 'Overspent' : running ? 'Left so far' : 'Saved'}</Typography>
            <Typography sx={{ ...sum, color: saved < 0 ? 'primary.main' : 'text.primary' }}>{rupees(Math.abs(saved))}</Typography>
          </Box>
        )}
      </Box>
      {used && (
        <Box sx={{ px: 2, pb: 1.75 }}>
          <Box aria-hidden sx={{ height: 8, borderRadius: '4px', bgcolor: 'rgba(158, 27, 30, 0.12)', mb: 0.75, overflow: 'hidden' }}>
            <Box sx={{ height: 8, borderRadius: '4px', bgcolor: SPENT, width: `${Math.max(0, Math.min(100, (spent / earned) * 100))}%` }} />
          </Box>
          <Typography variant="body2" color="text.secondary">{used}</Typography>
        </Box>
      )}
    </Cover>
  );
}

/** Four figures on one page, between its creases. */
export function Figures({ report }) {
  const figures = keyFigures(report);
  if (!figures.length) return null;
  return (
    <Box
      component="dl"
      sx={{
        ...page, overflow: 'hidden', display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, m: 0, mb: 2,
        backgroundPosition: '0 0', backgroundRepeat: 'repeat',
        backgroundImage: { xs: fold('50%'), sm: `${fold('25%')}, ${fold('50%')}, ${fold('75%')}` },
        '& > div:nth-of-type(n + 3)': { borderTop: { xs: '1px solid', sm: 0 }, borderColor: { xs: 'divider', sm: 'divider' } },
      }}
    >
      {figures.map(({ label, value, note }) => (
        <Box key={label} sx={{ px: 2, py: 1.5, minWidth: 0 }}>
          <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
          <Typography component="dd" sx={{ m: 0, fontFamily: DISPLAY, fontSize: '1.375rem', lineHeight: 1.35, overflowWrap: 'anywhere' }}>{value}</Typography>
          <Typography component="dd" color="text.secondary" sx={{ ...small, m: 0 }}>{note}</Typography>
        </Box>
      ))}
    </Box>
  );
}

function Key({ color, dashed, children }) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
      <Box component="span" aria-hidden sx={{ width: 18, flex: 'none', borderTop: `3px ${dashed ? 'dashed' : 'solid'}`, borderColor: color }} />
      <Typography component="span" variant="body2">{children}</Typography>
    </Box>
  );
}

const WIDTH = 320;
const HEIGHT = 150;

/** How the spending grew, day by day, next to the month before. */
export function Pace({ report }) {
  const theme = useTheme();
  const [picked, setPicked] = useState(null); // the day under the finger
  const now = totalsSoFar(report);
  const before = report.totalsBefore;
  if (!(report.spent > 0) || (now.length < 2 && !before)) return null;
  const length = Math.max(report.totals.length, before?.length || 0);
  const highest = Math.max(...now, ...(before || []));
  const x = (i) => (i / (length - 1)) * WIDTH;
  const y = (total) => HEIGHT - (Math.max(0, total) / highest) * (HEIGHT - 8);
  const points = (totals) => totals.map((total, i) => `${x(i).toFixed(1)},${y(total).toFixed(1)}`).join(' ');
  const color = SPENT;
  const grey = theme.palette.text.secondary;
  const day = Math.min(picked ?? now.length - 1, length - 1);
  // A finished month is compared as a whole: the month before can be a day longer.
  const whole = picked === null && !report.running;
  const pick = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPicked(Math.max(0, Math.min(length - 1, Math.round(((event.clientX - box.left) / box.width) * (length - 1)))));
  };
  const monthName = format(report.month, 'MMMM');
  return (
    <Section title={before ? `Compared with ${report.previousName}` : 'How the spending grew'} note={`${whole ? 'The whole month' : `Total by day ${day + 1}`}. Slide over the chart for another day.`}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2.5, rowGap: 0.25, mb: 1.5 }}>
        <Key color={color}>{monthName} <b>{day < now.length ? rupees(now[day]) : '–'}</b></Key>
        {before && <Key color={grey} dashed>{report.previousName} <b>{rupees(whole ? report.spentBefore : before[Math.min(day, before.length - 1)])}</b></Key>}
      </Box>
      <Box
        role="img"
        aria-label={`${monthName}: ${rupees(now[now.length - 1])} by day ${now.length}.${before ? ` ${report.previousName}: ${rupees(before[Math.min(now.length, before.length) - 1])} by then, ${rupees(report.spentBefore)} in the end.` : ''}`}
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={() => setPicked(null)}
        sx={{ position: 'relative', height: HEIGHT, touchAction: 'pan-y', borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Typography aria-hidden color="text.secondary" sx={{ ...small, position: 'absolute', left: 0, top: -2 }}>{shortAmount(highest)}</Typography>
        <svg width="100%" height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
          <line x1="0" x2={WIDTH} y1={y(highest / 2)} y2={y(highest / 2)} stroke={theme.palette.divider} vectorEffect="non-scaling-stroke" />
          <polygon points={`0,${HEIGHT} ${points(now)} ${x(now.length - 1)},${HEIGHT}`} fill={color} opacity="0.12" />
          {before && <polyline points={points(before)} fill="none" stroke={grey} strokeWidth="2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
          <polyline points={points(now)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {picked !== null && <line x1={x(day)} x2={x(day)} y1="0" y2={HEIGHT} stroke={grey} vectorEffect="non-scaling-stroke" />}
        </svg>
        {day < now.length && (
          <Box aria-hidden sx={{ position: 'absolute', width: 12, height: 12, m: '-6px', borderRadius: '50%', bgcolor: SPENT, border: '2px solid', borderColor: 'background.paper', left: `${(day / (length - 1)) * 100}%`, top: y(now[day]) }} />
        )}
      </Box>
      <Box aria-hidden sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5, color: 'text.secondary', ...small }}>
        <span>Day 1</span><span>{Math.round(length / 2)}</span><span>{length}</span>
      </Box>
      {before && report.running && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{report.previousName} ended at {rupees(report.spentBefore)}.</Typography>
      )}
    </Section>
  );
}

/** What went up and what went down, on two sides of one line. */
export function Changes({ report }) {
  const changes = report.changes.slice(0, 6);
  if (!changes.length) return null;
  const largest = Math.abs(changes[0].change);
  return (
    <Section title="Biggest changes" note={`${report.comparedUntil ? `By day ${report.comparedUntil}, c` : 'C'}ompared with ${report.previousName}`}>
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {changes.map(({ name, was, is, change }) => (
          <Box component="li" key={name} sx={{ py: 1 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{name}</Typography>
              <Typography sx={{ flex: 'none', fontWeight: 600, color: change > 0 ? 'primary.main' : 'success.main' }}>{moreOrLess(change)}</Typography>
            </Box>
            <Box aria-hidden sx={{ position: 'relative', height: 8, my: 0.5, '&::after': { content: '""', position: 'absolute', left: '50%', top: -2, bottom: -2, width: '1px', bgcolor: 'text.disabled' } }}>
              <Box sx={{ position: 'absolute', height: 8, width: `${Math.max(1, (Math.abs(change) / largest) * 50)}%`, [change > 0 ? 'left' : 'right']: '50%', bgcolor: change > 0 ? SPENT : EARNED, borderRadius: change > 0 ? '0 4px 4px 0' : '4px 0 0 4px' }} />
            </Box>
            <Typography color="text.secondary" sx={small}>{rupees(was)} before, {rupees(is)} now</Typography>
          </Box>
        ))}
      </Box>
    </Section>
  );
}

const noteSx = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };

const Entry = ({ t, date }) => (isNote(t) ? (
  <Box component="li" sx={{ py: 0.75 }}>
    <Typography color="text.secondary" sx={small}>Note</Typography>
    <Typography variant="body2" sx={noteSx}>{t.description}</Typography>
  </Box>
) : (
  <Box component="li" sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.75 }}>
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{entryName(t)}</Typography>
      {(date || t.description) && (
        <Typography color="text.secondary" sx={{ ...small, overflowWrap: 'anywhere' }}>{[date && format(new Date(t.date), 'd MMMM'), t.description].filter(Boolean).join(', ')}</Typography>
      )}
    </Box>
    <Typography variant="body2" sx={{ flex: 'none', fontWeight: 600, color: isIncome(t) ? 'success.main' : 'text.primary' }}>{isIncome(t) ? '+' : ''}{rupees(t.amount)}</Typography>
  </Box>
));

/** The month as a calendar. A tap on a day shows its entries. */
export function DayByDay({ report }) {
  const [open, setOpen] = useState(null);
  if (!(report.spent > 0)) return null;
  const spent = spentPerDay(report);
  const days = entriesPerDay(report);
  const most = Math.max(...spent);
  const chosen = open !== null && days.find((d) => d.date.getDate() === open);
  return (
    <Section title="Day by day" note="Darker means more spent. Tap a day for its entries.">
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.5 }}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name) => <Typography key={name} aria-hidden align="center" color="text.secondary" sx={small}>{name}</Typography>)}
        {spent.map((amount, i) => {
          const day = i + 1;
          const has = days.some((d) => d.date.getDate() === day);
          // The root keeps ordinary days apart when one day has the rent.
          const strength = amount > 0 ? Math.sqrt(amount / most) : 0;
          return (
            <ButtonBase
              key={day}
              disabled={!has}
              onClick={() => setOpen(open === day ? null : day)}
              aria-expanded={has ? open === day : undefined}
              aria-label={`${day} ${format(report.month, 'MMMM')}, ${rupees(amount)}`}
              sx={(theme) => ({
                ...(i === 0 && { gridColumnStart: getDay(startOfMonth(report.month)) + 1 }),
                display: 'flex', flexDirection: 'column', minHeight: 46, borderRadius: 1.5,
                bgcolor: strength ? alpha(theme.palette.primary.main, 0.1 + strength * 0.9) : 'action.hover',
                color: strength > 0.7 ? '#fff' : has ? 'text.primary' : 'text.secondary',
                outline: open === day ? `2px solid ${theme.palette.text.primary}` : 'none', outlineOffset: 1,
              })}
            >
              <Box component="span" sx={{ fontSize: '0.6875rem', lineHeight: 1.3 }}>{day}</Box>
              <Box component="span" sx={{ fontSize: '0.8125rem', lineHeight: 1.3, fontWeight: amount > 0 ? 600 : 400 }}>{has || day <= report.daysPassed ? shortAmount(amount) : ''}</Box>
            </ButtonBase>
          );
        })}
      </Box>
      {chosen && (
        <Box sx={{ mt: 1.5, px: 1.5, py: 1, borderRadius: 2, bgcolor: 'action.hover' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{format(chosen.date, 'EEEE, d MMMM')}</Typography>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>{chosen.entries.map((t) => <Entry key={t.id} t={t} />)}</Box>
        </Box>
      )}
    </Section>
  );
}

export function Largest({ report }) {
  const largest = largestExpenses(report);
  if (largest.length < 2) return null;
  return (
    <Section title="Largest expenses">
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, '& > li + li': { borderTop: '1px solid', borderColor: 'divider' } }}>
        {largest.map((t) => <Entry key={t.id} t={t} date />)}
      </Box>
    </Section>
  );
}

const DIARY_DAYS = 10; // more open with a tap

/** What was written down in the month: the days under each other, like the pages of a diary. */
export function Diary({ report }) {
  const [all, setAll] = useState(false);
  const diary = diaryOf(report);
  if (!diary.length) return null;
  const shown = all ? diary : diary.slice(0, DIARY_DAYS);
  return (
    <Section title="Diary" note={diaryText(diary)}>
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {shown.map(({ date, entries }, i) => (
          <Box component="li" key={date.getDate()} sx={{ display: 'flex', gap: 2 }}>
            <Box sx={{ flex: 'none', width: 48, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Box
                role="img"
                aria-label={format(date, 'EEEE, d MMMM')}
                sx={(theme) => ({ width: 48, py: 0.75, borderRadius: 2.5, textAlign: 'center', bgcolor: alpha(theme.palette.warning.main, theme.palette.mode === 'dark' ? 0.24 : 0.14) })}
              >
                <Typography aria-hidden sx={{ fontFamily: DISPLAY, fontSize: '1.375rem', lineHeight: 1.15 }}>{date.getDate()}</Typography>
                <Typography aria-hidden color="text.secondary" sx={small}>{format(date, 'EEE')}</Typography>
              </Box>
              {i < shown.length - 1 && <Box aria-hidden sx={{ flex: 1, width: '2px', minHeight: 12, my: 0.5, borderRadius: 1, bgcolor: 'divider' }} />}
            </Box>
            <Box sx={{ flex: 1, minWidth: 0, pb: i < shown.length - 1 ? 2.5 : 0, '& > div + div': { mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' } }}>
              {entries.map((t) => (
                <div key={t.id}>
                  <Typography color="text.secondary" sx={small}>{format(new Date(t.date), 'h:mm a')}</Typography>
                  <Typography sx={{ ...noteSx, lineHeight: 1.6 }}>{t.description}</Typography>
                </div>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
      {!all && diary.length > DIARY_DAYS && (
        <Button fullWidth onClick={() => setAll(true)} sx={{ mt: 1.5, minHeight: 48 }}>Show all {diary.length} days</Button>
      )}
    </Section>
  );
}

/** Earned and spent, month by month. `months` is null while they are loading. A tap opens a month. */
export function Months({ months, count, running, onOpen }) {
  if (months && months.filter((m) => m.recorded).length < 2) return null;
  const highest = months ? Math.max(1, ...months.map((m) => Math.max(m.spent, m.earned))) : 1;
  const average = months ? averageText(months) : '';
  const columns = { display: 'grid', gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` };
  const bar = (amount, color) => (
    <Box sx={{ width: 12, height: `${(Math.max(0, amount) / highest) * 100}%`, bgcolor: color, borderRadius: '4px 4px 0 0' }} />
  );
  return (
    <Section title={`The last ${count} months`} note={months ? average && `Spent ${average}.` : 'Loading'}>
      <Box sx={{ minHeight: 226 }}>
        {months && (
          <>
            <Box sx={{ display: 'flex', gap: 2.5, mb: 1.5 }}>
              <Key color={SPENT}>Spent</Key>
              <Key color={EARNED}>Earned</Key>
            </Box>
            <Box sx={columns}>
              {months.map((m, i) => {
                const last = i === months.length - 1;
                return (
                  <ButtonBase
                    key={m.start.getTime()}
                    disabled={last}
                    onClick={() => onOpen(m.start)}
                    aria-label={`${format(m.start, 'MMMM yyyy')}: spent ${rupees(m.spent)}, earned ${rupees(m.earned)}`}
                    sx={{ display: 'block', py: 0.5, borderRadius: 2, bgcolor: last ? 'action.hover' : 'transparent' }}
                  >
                    <Box sx={{ height: 120, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: '2px', borderBottom: '1px solid', borderColor: 'text.disabled' }}>
                      {bar(m.spent, SPENT)}{bar(m.earned, EARNED)}
                    </Box>
                    <Typography component="div" sx={{ ...small, fontWeight: last ? 700 : 400, mt: 0.5 }}>{format(m.start, 'MMM')}</Typography>
                    <Typography component="div" sx={{ ...small, fontWeight: 600 }}>{m.recorded ? shortAmount(m.spent) : '–'}</Typography>
                    <Typography component="div" color="text.secondary" sx={small}>{m.earned ? shortAmount(m.earned) : '–'}</Typography>
                  </ButtonBase>
                );
              })}
            </Box>
            <Typography color="text.secondary" sx={{ ...small, mt: 1 }}>
              Under each month: spent, then earned.{running ? ` ${format(months[count - 1].start, 'MMMM')} is not over yet.` : ''}
            </Typography>
          </>
        )}
      </Box>
    </Section>
  );
}
