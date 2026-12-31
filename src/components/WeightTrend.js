import React, { useMemo, useRef, useState } from 'react';
import {
  Box, Card, CardContent, Chip, IconButton, Menu, MenuItem, Typography, useTheme,
} from '@mui/material';
import { Share as ShareIcon } from '@mui/icons-material';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { addDays, differenceInCalendarDays, format } from 'date-fns';
import Loader from './Loader';
import { EARNED, SPENT, cardHead } from '../khata';
import lazyPage, { loadOrReload } from '../utils/lazyPage';
import { buildTrendMap, byDate } from '../utils/weightAnalytics';
import { buildCsv } from '../utils/weightCoach';

const PdfPreviewDialog = lazyPage(() => import('./PdfPreviewDialog'));

const RANGES = [{ days: 30, label: '30 days' }, { days: 90, label: '3 months' }, { days: 365, label: '1 year' }, { days: 0, label: 'All' }];
const WEIGHT_COLOR = '#2F5FA8';
const TREND_COLOR = SPENT;

const download = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
};

/** The weight over time, and the menu to share it as a PDF, a picture or a CSV file. */
const WeightTrend = ({ weights, journey, measurements, daily, height, gender, idealRange, onDone, onError }) => {
  const { palette } = useTheme();
  const [range, setRange] = useState(30);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [pdf, setPdf] = useState(null); // { doc, fileName }
  const chartRef = useRef(null);

  const today = new Date();
  const todayKey = format(today, 'yyyy-MM-dd');
  const allDays = weights.length ? differenceInCalendarDays(today, weights[weights.length - 1].date) + 1 : 0;
  const days = range || Math.max(30, allDays);

  const data = useMemo(() => {
    const trend = buildTrendMap([...weights].sort(byDate));
    const byDay = new Map();
    weights.forEach((w) => { // newest first: the last one written on a day counts
      const key = format(w.date, 'yyyy-MM-dd');
      if (!byDay.has(key)) byDay.set(key, w.weight);
    });
    return Array.from({ length: days }, (_, i) => {
      const date = addDays(new Date(), i - days + 1);
      const key = format(date, 'yyyy-MM-dd');
      return { label: format(date, days > 365 ? 'd MMM yy' : 'd MMM'), weight: byDay.get(key) ?? null, trend: trend[key] ?? null };
    });
    // todayKey: an app left open over midnight moves on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weights, days, todayKey]);

  if (!weights.length) return null;
  const target = journey?.target;
  const chart = () => chartRef.current?.querySelector('.recharts-wrapper');

  const run = (work, failed) => async () => {
    setMenuAnchor(null);
    setIsBusy(true);
    try {
      await work();
    } catch (error) {
      if (error?.name !== 'AbortError') { // the share window was closed
        console.error(failed, error);
        onError(failed);
      }
    } finally {
      setIsBusy(false);
    }
  };

  const sharePdf = run(async () => {
    const { generateWeightReport } = await loadOrReload(() => import('../utils/weightReport'));
    const doc = await generateWeightReport({
      weights, journey, measurements, daily, height, gender, selectedDays: days, idealRange, chartEl: chart(),
    });
    setPdf({ doc, fileName: `weight_report_${todayKey}.pdf` });
  }, 'The PDF could not be made. Please try again.');

  const sharePicture = run(async () => {
    const { default: html2canvas } = await loadOrReload(() => import('html2canvas'));
    const canvas = await html2canvas(chart(), { backgroundColor: palette.background.paper, scale: 2 });
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png'); });
    if (!blob) throw new Error('Empty picture');
    const name = `weight_chart_${todayKey}.png`;
    const files = [new File([blob], name, { type: 'image/png' })];
    if (navigator.canShare?.({ files })) {
      try {
        await navigator.share({ title: 'My weight', files });
        return;
      } catch (error) {
        if (error?.name === 'AbortError') throw error;
      }
    }
    download(blob, name);
    onDone('Picture downloaded');
  }, 'The picture could not be made. Please try again.');

  const shareCsv = run(async () => {
    download(new Blob([buildCsv(weights, daily)], { type: 'text/csv;charset=utf-8' }), `weight_data_${todayKey}.csv`);
    onDone('File downloaded');
  }, 'The file could not be made. Please try again.');

  const tick = { fill: palette.text.secondary, fontSize: 11 };
  return (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', ...cardHead }}>
          <Typography variant="h6">Weight over time</Typography>
          <IconButton onClick={(e) => setMenuAnchor(e.currentTarget)} disabled={isBusy} aria-label="Share">
            {isBusy ? <Loader size={24} /> : <ShareIcon />}
          </IconButton>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
          {RANGES.map((r) => (
            <Chip
              key={r.days} label={r.label} size="small" color={r.days === range ? 'primary' : 'default'}
              variant={r.days === range ? 'filled' : 'outlined'} aria-pressed={r.days === range} onClick={() => setRange(r.days)}
            />
          ))}
        </Box>
        <Box ref={chartRef} sx={{ height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={palette.divider} vertical={false} />
              <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis
                tick={tick} tickLine={false} axisLine={false} width={36}
                domain={([min, max]) => [Math.floor(Math.min(min, target ?? min) - 1), Math.ceil(Math.max(max, target ?? max) + 1)]}
              />
              <Tooltip
                formatter={(value, name) => [`${value} kg`, name]}
                contentStyle={{ background: palette.background.paper, borderColor: palette.divider, borderRadius: 8, fontSize: 12 }}
              />
              {target != null && (
                <ReferenceLine
                  y={target} stroke={EARNED} strokeDasharray="5 5"
                  label={{ value: `Goal ${target.toFixed(1)}`, fill: '#0B6E54', fontSize: 11, position: 'insideBottomRight' }}
                />
              )}
              <Line
                dataKey="weight" name="Weight" stroke={WEIGHT_COLOR} strokeWidth={2} connectNulls isAnimationActive={false}
                dot={days > 100 ? false : { r: 3, fill: WEIGHT_COLOR }}
              />
              <Line
                dataKey="trend" name="7-day average" stroke={TREND_COLOR} strokeWidth={2} strokeDasharray="6 3" connectNulls
                dot={false} activeDot={false} isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </Box>
        <Typography variant="caption" color="text.secondary" component="div" align="center" sx={{ mt: 1 }}>
          <span style={{ color: WEIGHT_COLOR }}>●</span> Weight &nbsp; <span style={{ color: TREND_COLOR }}>┅</span> 7-day average
        </Typography>
      </CardContent>

      <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)}>
        <MenuItem onClick={sharePdf}>PDF report</MenuItem>
        <MenuItem onClick={sharePicture}>Picture of the chart</MenuItem>
        <MenuItem onClick={shareCsv}>CSV file</MenuItem>
      </Menu>
      {pdf && (
        <React.Suspense fallback={null}>
          <PdfPreviewDialog
            doc={pdf.doc} fileName={pdf.fileName} title="Weight report" shareText="My weight report"
            onClose={() => setPdf(null)} onDone={onDone} onError={onError}
          />
        </React.Suspense>
      )}
    </Card>
  );
};

export default WeightTrend;
