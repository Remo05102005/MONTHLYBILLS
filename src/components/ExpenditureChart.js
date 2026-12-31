import React from 'react';
import { Box, Typography } from '@mui/material';
import { EARNED, INK, PAPER, RULE, SOFT_INK, SPENT } from '../khata';
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from 'recharts';

const ExpenditureTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <Box sx={{
        bgcolor: 'background.paper',
        p: 2,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        boxShadow: 4,
        minWidth: 200
      }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          {data.fullDate}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: SPENT }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Expense: ₹{Math.round(data.expense).toLocaleString('en-IN')}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: EARNED }} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            Income: ₹{Math.round(data.income).toLocaleString('en-IN')}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'text.secondary' }} />
          <Typography variant="body2" color="text.secondary">
            Transactions: {data.transactions}
          </Typography>
        </Box>
      </Box>
    );
  }
  return null;
};

/** Money spent per day. In a file of its own, because the chart library is large. */
export default function ExpenditureChart({ data, isMobile }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <CartesianGrid stroke={RULE} vertical={false} />
        <XAxis 
          dataKey="date" 
          stroke={SOFT_INK}
          fontSize={isMobile ? 10 : 12}
          tickMargin={10}
          axisLine={{ stroke: RULE }}
          tickLine={{ stroke: RULE }}
        />
        <YAxis 
          stroke={SOFT_INK}
          fontSize={isMobile ? 10 : 12}
          tickMargin={10}
          axisLine={{ stroke: RULE }}
          tickLine={{ stroke: RULE }}
          tickFormatter={(value) => `₹${value.toLocaleString('en-IN')}`}
        />
        <RechartsTooltip content={<ExpenditureTooltip />} />
        <Line 
          type="monotone" 
          dataKey="expense" 
          stroke={SPENT}
          strokeWidth={2}
          dot={{ fill: SPENT, stroke: PAPER, strokeWidth: 2, r: 5 }}
          activeDot={{ fill: INK, stroke: PAPER, strokeWidth: 2, r: 7 }}
          isAnimationActive={true}
          animationDuration={500}
        />
        <ReferenceLine y={0} stroke={RULE} strokeDasharray="3 3" />
      </LineChart>
    </ResponsiveContainer>
  );
}
