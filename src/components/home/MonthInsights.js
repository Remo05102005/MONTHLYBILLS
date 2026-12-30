import React, { memo, useState } from 'react';
import { Box, Typography, Select, MenuItem, FormControl, InputLabel } from '@mui/material';
import { spentByCategory } from '../../core/monthView';
import { amountOf } from '../../utils/monthReport';

/** One closer look at the month's records, chosen from a list. */
const MonthInsights = ({ transactions }) => {
  const [selectedInsight, setSelectedInsight] = useState('');

  const content = () => {
    switch (selectedInsight) {
      case 'category-breakdown':
        const categoryExpenses = spentByCategory(transactions);
        
        return (
          <Box sx={{ mt: 2 }}>
            <Typography variant="h6" gutterBottom>Expense Category Analysis</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Detailed breakdown of expenses by category and subcategory
            </Typography>
            {categoryExpenses
              .map(([category, amount]) => (
                <Box key={category} sx={{ display: 'flex', justifyContent: 'space-between', mb: 1, p: 1, borderRadius: 1, backgroundColor: 'action.hover' }}>
                  <Typography variant="body2">{category}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 'medium' }}>₹{amount.toLocaleString('en-IN')}</Typography>
                </Box>
              ))}
          </Box>
        );

      case 'top-categories':
        const topCategories = spentByCategory(transactions).slice(0, 3);

        return (
          <Box sx={{ mt: 2 }}>
            <Typography variant="h6" gutterBottom>Top Expense Categories</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Categories with highest expenditure for targeted cost optimization
            </Typography>
            {topCategories.map(([category, amount], index) => (
              <Box key={category} sx={{ display: 'flex', justifyContent: 'space-between', mb: 1, p: 1, borderRadius: 1, backgroundColor: 'action.hover' }}>
                <Typography variant="body2">{index + 1}. {category}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>₹{amount.toLocaleString('en-IN')}</Typography>
              </Box>
            ))}
          </Box>
        );

      case 'savings-analysis':
        const totalIncome = transactions
          .filter(t => t.type === 'income')
          .reduce((sum, t) => sum + amountOf(t), 0);
        const totalExpenses = transactions
          .filter(t => t.type === 'expense')
          .reduce((sum, t) => sum + amountOf(t), 0);
        const savings = totalIncome - totalExpenses;
        const savingsRate = totalIncome > 0
          ? (savings / totalIncome) * 100
          : (totalExpenses > 0 ? -100 : 0);

        return (
          <Box sx={{ mt: 2 }}>
            <Typography variant="h6" gutterBottom>Savings Analysis</Typography>
            <Typography>Savings Rate: {savingsRate.toFixed(2)}%</Typography>
            <Typography>Total Savings: ₹{savings.toLocaleString('en-IN')}</Typography>
            <Typography>Income: ₹{totalIncome.toLocaleString('en-IN')}</Typography>
            <Typography>Expenses: ₹{totalExpenses.toLocaleString('en-IN')}</Typography>
          </Box>
        );

      default:
        return null;
    }
  };

  return (
    <Box sx={{ mt: 4 }}>
      <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main' }}>
        Professional Financial Analysis
      </Typography>
      <FormControl fullWidth>
        <InputLabel>Select Insight Type</InputLabel>
        <Select
          value={selectedInsight}
          label="Select Insight Type"
          onChange={(e) => setSelectedInsight(e.target.value)}
          sx={{
            borderRadius: 2,
            backgroundColor: 'background.paper',
          }}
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
