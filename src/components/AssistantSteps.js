import React, { useEffect, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import { Check as DoneIcon, RadioButtonUnchecked as OpenIcon, Remove as FailedIcon } from '@mui/icons-material';

// What the assistant is doing right now, and what it did for an answer. The steps come from src/ai/agent.js.

const bounce = keyframes`0%, 60%, 100% { transform: none; opacity: 0.4; } 30% { transform: translateY(-4px); opacity: 1; }`;
const appear = keyframes`from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; }`;
const MOVING = '@media (prefers-reduced-motion: no-preference)';

/** The steps with one more: a step that is known already is replaced. */
export const withStep = (steps, step) =>
  (steps.some((s) => s.id === step.id) ? steps.map((s) => (s.id === step.id ? step : s)) : [...steps, step]);

const Dots = () => (
  <Box aria-hidden sx={{ display: 'inline-flex', gap: '3px', width: 20, flexShrink: 0 }}>
    {[0, 1, 2].map((i) => (
      <Box key={i} sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: 'primary.main', [MOVING]: { animation: `${bounce} 1.2s ${i * 0.15}s infinite` } }} />
    ))}
  </Box>
);

const PART = { done: [DoneIcon, 'success.main', 'done'], skipped: [FailedIcon, 'text.disabled', 'left out'], open: [OpenIcon, 'text.disabled', 'open'] };

/** The plan of a larger task, as a checklist. */
const Plan = ({ parts }) => (
  <Box component="ul" aria-label="Plan" sx={{ listStyle: 'none', m: 0, mb: 1, p: 1.5, borderRadius: 3, border: 1, borderColor: 'divider' }}>
    {parts.map((part, i) => {
      const [Icon, color, says] = PART[part.state] || PART.open;
      return (
        <Box component="li" key={i} sx={{ display: 'flex', gap: 1, py: 0.25 }}>
          <Icon titleAccess={says} sx={{ fontSize: 16, mt: '2px', flexShrink: 0, color }} />
          <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere', color: part.state === 'open' ? 'text.primary' : 'text.secondary' }}>{part.task}</Typography>
        </Box>
      );
    })}
  </Box>
);

const Step = ({ step }) => {
  if (step.state === 'plan') return <Plan parts={step.parts} />;
  if (step.state === 'said') {
    return <Typography variant="body2" sx={{ py: 0.5, overflowWrap: 'anywhere', [MOVING]: { animation: `${appear} 250ms ease-out` } }}>{step.label.replace(/\*\*/g, '')}</Typography>;
  }
  const Icon = step.state === 'done' ? DoneIcon : FailedIcon;
  return (
    <Box sx={{ display: 'flex', gap: 1, py: 0.25, [MOVING]: { animation: `${appear} 250ms ease-out` } }}>
      <Box sx={{ width: 20, flexShrink: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', height: 20 }}>
        {step.state === 'doing' ? <Dots /> : <Icon sx={{ fontSize: 16, color: step.state === 'done' ? 'success.main' : 'text.disabled' }} />}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: step.state === 'doing' ? 'text.primary' : 'text.secondary' }}>{step.label}</Typography>
        {(step.detail || step.found) && (
          <Typography variant="caption" component="div" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            {[step.detail, step.found].filter(Boolean).join(' · ')}
          </Typography>
        )}
      </Box>
    </Box>
  );
};

/** While it works: each step as it happens, and how long it has taken. */
export const LiveSteps = ({ steps, waiting }) => {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const began = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  const active = steps.filter((s) => s.state === 'doing');
  const now = active.length ? active[active.length - 1].label : steps.length ? 'Putting the answer together' : 'Reading your question';
  return (
    <Box sx={{ mb: 1.5 }}>
      {steps.map((step) => <Step key={step.id} step={step} />)}
      {!waiting && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.25, color: 'text.secondary' }}>
          {!active.length && <Dots />}
          {/* Read out once per step. The seconds are not. */}
          <Typography
            role="status"
            variant="body2"
            sx={active.length ? { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' } : undefined}
          >
            {now}…
          </Typography>
          {seconds >= 3 && <Typography variant="caption" aria-hidden sx={{ pl: active.length ? 3.5 : 0 }}>{seconds} s</Typography>}
        </Box>
      )}
    </Box>
  );
};

/** Under an answer: one line on the work behind it, and the steps after a tap. */
export const PastSteps = ({ steps = [], seconds }) => {
  const [open, setOpen] = useState(false);
  const count = steps.filter((s) => s.state === 'done').length;
  if (!count) return null;
  return (
    <Box sx={{ mt: -1, mb: 1.5 }}>
      <Button size="small" color="inherit" aria-expanded={open} onClick={() => setOpen(!open)} sx={{ textTransform: 'none', color: 'text.secondary', fontWeight: 400 }}>
        {count === 1 ? '1 step' : `${count} steps`} in {Math.max(1, seconds)} s
      </Button>
      {open && <Box sx={{ pl: 1 }}>{steps.map((step) => <Step key={step.id} step={step} />)}</Box>}
    </Box>
  );
};
