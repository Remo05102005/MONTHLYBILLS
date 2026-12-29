import React from 'react';
import { Box, Typography } from '@mui/material';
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
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: 'primary.main', mb: 1 }}>
          {data.fullDate}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'error.main' }} />
          <Typography variant="body2" color="error.main" sx={{ fontWeight: 600 }}>
            Expense: ₹{Math.round(data.expense).toLocaleString('en-IN')}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: 'success.main' }} />
          <Typography variant="body2" color="success.main" sx={{ fontWeight: 600 }}>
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
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis 
          dataKey="date" 
          stroke="#6b7280"
          fontSize={isMobile ? 10 : 12}
          tickMargin={10}
          axisLine={{ stroke: '#9ca3af' }}
          tickLine={{ stroke: '#9ca3af' }}
        />
        <YAxis 
          stroke="#6b7280"
          fontSize={isMobile ? 10 : 12}
          tickMargin={10}
          axisLine={{ stroke: '#9ca3af' }}
          tickLine={{ stroke: '#9ca3af' }}
          tickFormatter={(value) => `₹${value.toLocaleString('en-IN')}`}
        />
        <RechartsTooltip content={<ExpenditureTooltip />} />
        <Line 
          type="monotone" 
          dataKey="expense" 
          stroke="#ef4444" 
          strokeWidth={3}
          dot={{ fill: '#ef4444', stroke: '#ef4444', strokeWidth: 2, r: 4 }}
          activeDot={{ fill: '#ef4444', stroke: '#ef4444', strokeWidth: 3, r: 6 }}
          isAnimationActive={true}
          animationDuration={500}
        />
        <ReferenceLine y={0} stroke="#9ca3af" strokeDasharray="3 3" />
      </LineChart>
    </ResponsiveContainer>
  );
}
