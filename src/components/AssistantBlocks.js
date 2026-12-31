import React, { useState } from 'react';
import { Box, Button, Divider, Paper, Typography, useTheme } from '@mui/material';
import { format, isValid, parse } from 'date-fns';

// The charts, lists and numbers in the assistant's answers. See src/ai/outputs.js for what is in a block.

const FIRST = 8;
const money = (value) => `${value < 0 ? '-' : ''}₹${Math.abs(Number(value) || 0).toLocaleString('en-IN')}`;

// The database leaves out empty lists, so none of them is taken for granted.
const listOf = (value) => Object.values(value || {});

const PATTERNS = [[/^\d{4}-\d{2}-\d{2}$/, 'yyyy-MM-dd', 'd MMM yyyy'], [/^\d{4}-\d{2}$/, 'yyyy-MM', 'MMM yyyy']];
const readable = (name) => {
  const text = String(name ?? '');
  const day = text.replace(/^week of /, '');
  const found = PATTERNS.find(([test]) => test.test(day));
  const date = found && parse(day, found[1], new Date());
  if (!date || !isValid(date)) return text;
  return `${text === day ? '' : 'Week of '}${format(date, found[2])}`;
};

const Card = ({ title, children }) => (
  <Paper variant="outlined" sx={{ p: 2, mb: 1.5, borderRadius: 3, boxShadow: 'none' }} component="section" aria-label={title}>
    {title && <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>{title}</Typography>}
    {children}
  </Paper>
);

/** Shows the first few, and the rest after a tap. `more` is what the answer itself left out. */
const useFirst = (list, more = 0) => {
  const [all, setAll] = useState(false);
  const hidden = list.length - FIRST;
  return [
    all ? list : list.slice(0, FIRST),
    <React.Fragment key="more">
      {!all && hidden > 0 && <Button size="small" onClick={() => setAll(true)}>Show {hidden} more</Button>}
      {more > 0 && (all || hidden <= 0) && <Typography variant="caption" color="text.secondary">and {more} more</Typography>}
    </React.Fragment>,
  ];
};

const Numbers = ({ block }) => (
  <Card>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 2 }}>
      {listOf(block.items).map((item, i) => (
        <Box key={i} sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" component="div">{item.label}</Typography>
          <Typography variant="h6" component="div" sx={{ overflowWrap: 'anywhere' }}>
            {item.money ? money(item.value) : Number(item.value).toLocaleString('en-IN')}
          </Typography>
        </Box>
      ))}
    </Box>
  </Card>
);

const Chart = ({ block }) => {
  // Two hues that stay apart for colour-blind eyes, chosen for each background.
  const colors = useTheme().palette.mode === 'dark' ? ['#338ced', '#e76624'] : ['#257de0', '#f47230'];
  const series = listOf(block.series);
  const rows = listOf(block.rows);
  const [visible, more] = useFirst(rows, block.more);
  const largest = Math.max(1, ...rows.flatMap((row) => listOf(row.values).map(Number)));
  return (
    <Card title={block.title}>
      {series.length > 1 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 1 }}>
          {series.map((name, i) => (
            <Box key={name} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: colors[i] }} />
              <Typography variant="caption">{name}</Typography>
            </Box>
          ))}
        </Box>
      )}
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {visible.map((row) => (
          <Box component="li" key={row.name} sx={{ mb: 1.25 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{readable(row.name)}</Typography>
              {series.length === 1 && <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>{money(row.values[0])}</Typography>}
            </Box>
            {series.map((name, i) => (
              <Box key={name} sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: '2px' }}>
                <Box sx={{ flex: 1, height: 8 }} aria-hidden>
                  <Box sx={{ height: '100%', width: `${Math.max(0, (Number(row.values[i]) / largest) * 100)}%`, minWidth: Number(row.values[i]) > 0 ? 3 : 0, bgcolor: colors[i], borderRadius: '0 4px 4px 0' }} />
                </Box>
                {series.length > 1 && (
                  <Typography variant="caption" sx={{ width: 84, textAlign: 'right' }} aria-label={`${name}: ${money(row.values[i])}`}>{money(row.values[i])}</Typography>
                )}
              </Box>
            ))}
          </Box>
        ))}
      </Box>
      {more}
    </Card>
  );
};

const Records = ({ block }) => {
  const [visible, more] = useFirst(listOf(block.records), block.more);
  return (
    <Card title={block.title}>
      {visible.map((record, i) => (
        <React.Fragment key={i}>
          {i > 0 && <Divider />}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.75 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{record.name}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                {[readable(record.date), record.note].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
            <Typography variant="body2" sx={{ whiteSpace: 'nowrap', color: record.income ? 'success.main' : 'text.primary' }}>
              {!record.is_note && `${record.income ? '+' : ''}${money(record.amount)}`}
            </Typography>
          </Box>
        </React.Fragment>
      ))}
      {more}
    </Card>
  );
};

const KINDS = { numbers: Numbers, chart: Chart, records: Records };

export default function AssistantBlocks({ blocks }) {
  return listOf(blocks).map((block, i) => {
    const Block = KINDS[block?.kind]; // a kind from a newer version is left out
    return Block ? <Block key={i} block={block} /> : null;
  });
}

/** The follow-up questions that came with an answer. */
export const nextQuestions = (blocks) =>
  listOf(blocks).filter((b) => b?.kind === 'next').flatMap((b) => listOf(b.questions)).slice(0, 3);
