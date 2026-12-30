import React, { memo } from 'react';
import { Box, Typography, Grid, Card } from '@mui/material';
import {
  CalendarToday as CalendarIcon,
  Insights as InsightsIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Equalizer as EqualizerIcon,
} from '@mui/icons-material';
import { format } from 'date-fns';

/** The month's totals. Until the month is there, from this phone or from the database, they are not known. They are not 0. */
const MonthSummary = ({ month, statistics, count, isKnown, loading, onPickMonth }) => {
  const note = (text) => (isKnown ? text : (loading && 'Loading') || '\u00a0');
  const rupees = (value) => (isKnown ? `₹${value.toLocaleString('en-IN')}` : '–');

  return (
    <Card sx={{ height: '100%', overflow: 'hidden', boxShadow: 3 }}>
      <Box sx={{ 
        background: 'linear-gradient(135deg, #1f2937 0%, #111827 100%)',
        color: 'white',
        p: 2,
        borderBottom: '1px solid rgba(255,255,255,0.1)'
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <InsightsIcon sx={{ fontSize: 24, mr: 1, display: { xs: 'none', sm: 'block' } }} />
            <Typography variant="h6" sx={{ fontWeight: 'bold', letterSpacing: '0.5px', fontSize: { xs: '0.875rem', sm: '1.25rem' }, lineHeight: 1.3 }}>
              FINANCIAL SUMMARY
            </Typography>
          </Box>
          <Box
            onClick={onPickMonth}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              opacity: 0.8,
              fontSize: '0.8rem',
              fontFamily: 'monospace',
              cursor: 'pointer',
              backgroundColor: 'rgba(255,255,255,0.1)',
              borderRadius: 2,
              px: { xs: 1, sm: 1.5 },
              py: 0.5,
              transition: 'all 0.3s ease',
              border: '1px solid rgba(255,255,255,0.2)',
              '&:hover': {
                opacity: 1,
                backgroundColor: 'rgba(255,255,255,0.2)',
                transform: 'translateY(-1px)',
                boxShadow: '0 4px 12px rgba(255,255,255,0.1)',
                borderColor: 'rgba(255,255,255,0.4)'
              },
              '&:active': {
                transform: 'translateY(0)',
                boxShadow: 'none'
              }
            }}
          >
            <CalendarIcon sx={{ fontSize: 16, opacity: 0.8 }} />
            <Typography noWrap sx={{ fontWeight: 'bold', fontSize: { xs: '0.875rem', sm: '1rem' } }}>
              {format(month, 'MMM yyyy').toUpperCase()}
            </Typography>
            <Box
              component="span"
              sx={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: 'rgba(255,255,255,0.6)',
                ml: 0.5,
                animation: 'pulse 2s infinite'
              }}
            />
          </Box>
        </Box>
      </Box>

      <Box sx={{ p: 2 }}>
        <Grid container spacing={2}>
          {/* Total Income */}
          <Grid item xs={6}>
            <Box sx={{ 
              p: 2, 
              borderRadius: 4, 
              backgroundColor: 'rgba(34, 197, 94, 0.08)',
              border: '1px solid rgba(34, 197, 94, 0.2)',
              minHeight: 90,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              transition: 'all 0.2s ease',
              '&:hover': {
                backgroundColor: 'rgba(34, 197, 94, 0.12)',
                transform: 'translateY(-2px)',
                boxShadow: '0 4px 12px rgba(34, 197, 94, 0.15)'
              }
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="caption" color="success.main" sx={{ fontWeight: 'bold', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Total Income
                </Typography>
                <TrendingUpIcon color="success" sx={{ fontSize: 16 }} />
              </Box>
              <Typography 
                variant="h5" 
                color="success.main" 
                sx={{ 
                  fontWeight: 'bold',
                  fontSize: { xs: '0.9rem', sm: '1.2rem' },
                  overflow: 'visible',
                  textOverflow: 'clip',
                  whiteSpace: 'normal',
                  fontFamily: 'monospace',
                  lineHeight: 1.1,
                  minHeight: { xs: '20px', sm: '26px' },
                  wordBreak: 'break-word',
                  textAlign: 'right',
                  width: '100%'
                }}
              >
                {rupees(statistics.income)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem', opacity: 0.8 }}>
                {note(`${count} transactions`)}
              </Typography>
            </Box>
          </Grid>

          {/* Total Expenditure */}
          <Grid item xs={6}>
            <Box sx={{ 
              p: 2, 
              borderRadius: 4, 
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              minHeight: 90,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              transition: 'all 0.2s ease',
              '&:hover': {
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                transform: 'translateY(-2px)',
                boxShadow: '0 4px 12px rgba(239, 68, 68, 0.15)'
              }
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="caption" color="error.main" sx={{ fontWeight: 'bold', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Total Expense
                </Typography>
                <TrendingDownIcon color="error" sx={{ fontSize: 16 }} />
              </Box>
              <Typography 
                variant="h5" 
                color="error.main" 
                sx={{ 
                  fontWeight: 'bold',
                  fontSize: { xs: '0.9rem', sm: '1.2rem' },
                  overflow: 'visible',
                  textOverflow: 'clip',
                  whiteSpace: 'normal',
                  fontFamily: 'monospace',
                  lineHeight: 1.1,
                  minHeight: { xs: '20px', sm: '26px' },
                  wordBreak: 'break-word',
                  textAlign: 'right',
                  width: '100%'
                }}
              >
                {rupees(statistics.expenses)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem', opacity: 0.8 }}>
                {note(`${statistics.activeDays} active days`)}
              </Typography>
            </Box>
          </Grid>

          {/* Average Expenditure */}
          <Grid item xs={6}>
            <Box sx={{ 
              p: 2, 
              borderRadius: 4, 
              backgroundColor: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.2)',
              minHeight: 90,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              transition: 'all 0.2s ease',
              '&:hover': {
                backgroundColor: 'rgba(245, 158, 11, 0.12)',
                transform: 'translateY(-2px)',
                boxShadow: '0 4px 12px rgba(245, 158, 11, 0.15)'
              }
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="caption" color="warning.main" sx={{ fontWeight: 'bold', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Avg Daily Expense
                </Typography>
                <TrendingDownIcon color="warning" sx={{ fontSize: 16 }} />
              </Box>
              <Typography 
                variant="h5" 
                color="warning.main" 
                sx={{ 
                  fontWeight: 'bold',
                  fontSize: { xs: '0.9rem', sm: '1.2rem' },
                  overflow: 'visible',
                  textOverflow: 'clip',
                  whiteSpace: 'normal',
                  fontFamily: 'monospace',
                  lineHeight: 1.1,
                  minHeight: { xs: '20px', sm: '26px' },
                  wordBreak: 'break-word',
                  textAlign: 'right',
                  width: '100%'
                }}
              >
                {rupees(Math.round(statistics.avgDailyExpense))}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem', opacity: 0.8 }}>
                Per day
              </Typography>
            </Box>
          </Grid>

          {/* Remaining Balance */}
          <Grid item xs={6}>
            <Box sx={{ 
              p: 2, 
              borderRadius: 4, 
              backgroundColor: statistics.savings >= 0 ? 'rgba(34, 197, 94, 0.08)' : 'rgba(239, 68, 68, 0.08)',
              border: `1px solid ${statistics.savings >= 0 ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)'}`,
              minHeight: 90,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              transition: 'all 0.2s ease',
              '&:hover': {
                backgroundColor: statistics.savings >= 0 ? 'rgba(34, 197, 94, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                transform: 'translateY(-2px)',
                boxShadow: statistics.savings >= 0 ? '0 4px 12px rgba(34, 197, 94, 0.15)' : '0 4px 12px rgba(239, 68, 68, 0.15)'
              }
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="caption" color={statistics.savings >= 0 ? 'success.main' : 'error.main'} sx={{ fontWeight: 'bold', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Remaining Balance
                </Typography>
                <EqualizerIcon color={statistics.savings >= 0 ? 'success' : 'error'} sx={{ fontSize: 16 }} />
              </Box>
              <Typography 
                variant="h5" 
                color={statistics.savings >= 0 ? 'success.main' : 'error.main'} 
                sx={{ 
                  fontWeight: 'bold',
                  fontSize: { xs: '0.9rem', sm: '1.2rem' },
                  overflow: 'visible',
                  textOverflow: 'clip',
                  whiteSpace: 'normal',
                  fontFamily: 'monospace',
                  lineHeight: 1.1,
                  minHeight: { xs: '20px', sm: '26px' },
                  wordBreak: 'break-word',
                  textAlign: 'right',
                  width: '100%'
                }}
              >
                {rupees(statistics.savings)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem', opacity: 0.8 }}>
                {note(`${statistics.savings >= 0 ? 'Surplus' : 'Deficit'} • ${statistics.savingsRate.toFixed(1)}% rate`)}
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Box>
    </Card>
  );
};

export default memo(MonthSummary);
