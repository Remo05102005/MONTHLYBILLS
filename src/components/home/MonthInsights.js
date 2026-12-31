import React, { memo, useState } from 'react';
import { Box, Typography, Select, MenuItem, FormControl, InputLabel } from '@mui/material';
import Heading from '../Heading';
import { page } from '../../khata';
import { spentByCategory } from '../../core/monthView';
import { amountOf, isExpense, isIncome } from '../../utils/monthReport';

/** One closer look at the month's records, chosen from a list. */
const MonthInsights = ({ transactions }) => {
  const [selectedInsight, setSelectedInsight] = useState('');

  const content = () => {
    switch (selectedInsight) {
      case 'category-breakdown':
        const categoryExpenses = spentByCategory(transactions);
        
        return (
          <Box sx={{ ...page, mt: 1.25, p: 2 }}>
            <Typography variant="h6" gutterBottom>Expense Category Analysis</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Detailed breakdown of expenses by category and subcategory
            </Typography>
            {categoryExpenses
              .map(([category, amount]) => (
                <Box key={category} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{category}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, flex: 'none' }}>₹{amount.toLocaleString('en-IN')}</Typography>
                </Box>
              ))}
          </Box>
        );

      case 'top-categories':
        const topCategories = spentByCategory(transactions).slice(0, 3);

        return (
          <Box sx={{ ...page, mt: 1.25, p: 2 }}>
            <Typography variant="h6" gutterBottom>Top Expense Categories</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Categories with highest expenditure for targeted cost optimization
            </Typography>
            {topCategories.map(([category, amount], index) => (
              <Box key={category} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{index + 1}. {category}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, flex: 'none' }}>₹{amount.toLocaleString('en-IN')}</Typography>
              </Box>
            ))}
          </Box>
        );

      case 'savings-analysis':
        const totalIncome = transactions
          .filter(isIncome)
          .reduce((sum, t) => sum + amountOf(t), 0);
        const totalExpenses = transactions
          .filter(isExpense)
          .reduce((sum, t) => sum + amountOf(t), 0);
        const savings = totalIncome - totalExpenses;
        const savingsRate = totalIncome > 0
          ? (savings / totalIncome) * 100
          : (totalExpenses > 0 ? -100 : 0);

        return (
          <Box sx={{ ...page, mt: 1.25, p: 2 }}>
            <Typography variant="h6" gutterBottom>Savings Analysis</Typography>
            {[
              ['Income', `₹${totalIncome.toLocaleString('en-IN')}`],
              ['Expenses', `₹${totalExpenses.toLocaleString('en-IN')}`],
              ['Total Savings', `₹${savings.toLocaleString('en-IN')}`],
              ['Savings Rate', `${savingsRate.toFixed(2)}%`],
            ].map(([name, value]) => (
              <Box key={name} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                <Typography variant="body2">{name}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{value}</Typography>
              </Box>
            ))}
          </Box>
        );

      default:
        return null;
    }
  };

  return (
    <Box sx={{ mt: 4 }}>
      <Heading>A closer look</Heading>
      <FormControl fullWidth>
        <InputLabel>Select Insight Type</InputLabel>
        <Select
          value={selectedInsight}
          label="Select Insight Type"
          onChange={(e) => setSelectedInsight(e.target.value)}
        >
          <MenuItem value="category-breakdown">Expense Category Analysis</MenuItem>
          <MenuItem value="top-categories">Top Expense Categories</MenuItem>
          <MenuItem value="savings-analysis">Savings & Investment Analysis</MenuItem>
        </Select>
      </FormControl>
      {content()}
    </Box>
  );
};

export default memo(MonthInsights);
