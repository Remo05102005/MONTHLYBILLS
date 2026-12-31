import React from 'react';
import { Box, Typography } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import { DISPLAY } from '../khata';

const appear = keyframes`from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; }`;

// The model marks important words with **stars**.
const Words = ({ text }) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

const HEADING = /^#{1,6}\s+(.+)$/;
const ITEM = /^(\s*)(?:[-*•]|(\d{1,3}[.)]))\s+(.+)$/;

/** An answer of the assistant: paragraphs, "- " and "1. " lists, "### " headings. A new answer comes in line by line. */
export default function AssistantText({ text, fresh }) {
  const lines = String(text ?? '').split('\n');
  return lines.map((line, i) => {
    // All of it is in the page at once, for screen readers too. Only the look is staggered.
    const motion = fresh && {
      '@media (prefers-reduced-motion: no-preference)': { animation: `${appear} 280ms ease-out ${Math.min(i * 70, 1400)}ms both` },
    };
    if (!line.trim()) return <Box key={i} sx={{ height: 8 }} />;
    const heading = HEADING.exec(line);
    if (heading) {
      return (
        <Typography key={i} component="h3" sx={{ fontFamily: DISPLAY, fontSize: '1.0625rem', lineHeight: 1.35, mt: i ? 0.5 : 0, mb: 0.25, ...motion }}>
          {heading[1].replace(/\*\*/g, '')}
        </Typography>
      );
    }
    const item = ITEM.exec(line);
    if (item) {
      return (
        <Box key={i} sx={{ display: 'flex', gap: 1, pl: item[1].length > 1 ? 2 : 0, mb: 0.25, ...motion }}>
          <span>{item[2] || '•'}</span>
          <Box component="span" sx={{ minWidth: 0 }}><Words text={item[3]} /></Box>
        </Box>
      );
    }
    return <Box key={i} sx={motion || undefined}><Words text={line} /></Box>;
  });
}
