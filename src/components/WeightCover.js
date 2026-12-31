import React from 'react';
import { Box, IconButton, LinearProgress, Typography } from '@mui/material';
import { Tune as SettingsIcon } from '@mui/icons-material';
import { format, isSameDay } from 'date-fns';
import { DISPLAY, FOIL, ON_CLOTH, foil } from '../khata';
import Cover from './Cover';

const MARGIN = 0.05; // smaller changes would read as 0.0

/** The last weigh-ins as a gold line. The chart with its numbers is under Progress. */
const Line = ({ weights }) => {
  const last = weights.slice(0, 14).map((w) => w.weight).reverse();
  if (last.length < 3) return null;
  const [low, high] = [Math.min(...last), Math.max(...last)];
  const points = last.map((w, i) => [(i / (last.length - 1)) * 300, 32 - ((w - low) / (high - low || 1)) * 26]);
  return (
    <Box component="svg" aria-hidden viewBox="-4 0 308 38" sx={{ display: 'block', width: '100%', height: 'auto', maxHeight: 60, my: 0.5 }}>
      <polygon points={`0,38 ${points.map((p) => p.join(',')).join(' ')} 300,38`} fill={FOIL} opacity="0.16" />
      <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke={FOIL} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r="3.5" fill="#FFF3E8" stroke={FOIL} strokeWidth="1.5" />
    </Box>
  );
};

/** The top of the Weight page: the weight now, how it changed, and how far the goal is. `children` are the tabs. */
const WeightCover = ({ weights, latest, previous, bmi, journey, onSettings, children }) => {
  const change = latest && previous ? latest.weight - previous.weight : 0;
  const isLogged = !!latest && isSameDay(latest.date, new Date());
  const quiet = { color: ON_CLOTH };
  return (
    <Cover
      lotus={['92% 18%', 200]}
      cover={(
        <Box sx={{ px: 3, pt: 1.5, pb: 1.25 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h5" component="h1">Weight</Typography>
            <IconButton onClick={onSettings} disabled={!onSettings} aria-label="Goal and details" sx={{ color: 'inherit', mr: -1, width: 48, height: 48 }}><SettingsIcon /></IconButton>
          </Box>
          {latest && (
            <>
              <Typography variant="body2" sx={quiet}>{isLogged ? 'Today' : format(latest.date, 'd MMM yyyy')}</Typography>
              <Typography sx={{ fontFamily: DISPLAY, ...foil, fontSize: '3.25rem', lineHeight: 1.15 }}>{latest.weight} kg</Typography>
              <Line weights={weights} />
              <Typography variant="body2" sx={quiet}>
                {[
                  previous && (Math.abs(change) < MARGIN ? 'Same as last time'
                    : `${Math.abs(change).toFixed(1)} kg ${change < 0 ? 'less' : 'more'} than last time`),
                  bmi && `BMI ${bmi.value.toFixed(1)} (${bmi.label})`,
                ].filter(Boolean).join(' · ')}
              </Typography>
            </>
          )}
          {latest && journey?.target != null && (
            <Box sx={{ mt: 1.75, mb: 0.5 }}>
              <LinearProgress
                variant="determinate" value={journey.progressPct || 0} aria-label="Progress to the goal"
                sx={{ height: 8, borderRadius: 4, mb: 0.75, bgcolor: 'rgba(255, 243, 232, 0.25)', '& .MuiLinearProgress-bar': { bgcolor: FOIL } }}
              />
              <Typography variant="body2">
                {journey.remaining === 0 ? `You have reached your goal of ${journey.target.toFixed(1)} kg 🎉`
                  : `${journey.remaining.toFixed(1)} kg to go to ${journey.target.toFixed(1)} kg`}
              </Typography>
            </Box>
          )}
        </Box>
      )}
    >
      {children}
    </Cover>
  );
};

export default WeightCover;
