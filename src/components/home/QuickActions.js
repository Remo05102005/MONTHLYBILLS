import React, { memo } from 'react';
import { Box, Typography, Grid, Button } from '@mui/material';
import {
  Assessment as ReportIcon,
} from '@mui/icons-material';
import SmartToyIcon from '@mui/icons-material/SmartToy';

const QuickActions = ({ isMobile, onChart, onReport, onChat }) => (
  <Box sx={{ mt: 4, mb: 3 }}>
    <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main' }}>
      Quick Actions
    </Typography>
    <Grid container spacing={2}>
      {/* Mobile: Compact action cards */}
      {isMobile ? (
        <>
  <Grid item xs={12}>
    <Button
      fullWidth
      variant="contained"
      onClick={onChart}
      sx={{
        borderRadius: 2,
        textTransform: 'none',
        py: 1.25,
        px: 1,
        minHeight: 48,
        fontSize: '0.85rem',
        fontWeight: 700,
        background: 'linear-gradient(135deg, #2563eb 0%, #3b82f6 100%)',
        '&:hover': {
          background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 100%)',
          transform: 'translateY(-2px)',
          boxShadow: '0 4px 15px rgba(37, 99, 235, 0.4)',
        },
        transition: 'all 0.3s ease',
        boxShadow: '0 4px 15px rgba(37, 99, 235, 0.3)',
      }}
    >
      📈 View Analytics
    </Button>
  </Grid>
          <Grid item xs={12}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<ReportIcon sx={{ fontSize: 20 }} />}
              onClick={onReport}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                py: 1.25,
                px: 1,
                minHeight: 48,
                fontSize: '0.85rem',
                fontWeight: 600,
                borderColor: 'primary.light',
                color: 'primary.main',
                backgroundColor: 'rgba(33, 150, 243, 0.05)',
                '&:hover': {
                  backgroundColor: 'rgba(33, 150, 243, 0.1)',
                  borderColor: 'primary.main',
                  transform: 'translateY(-1px)',
                },
                transition: 'all 0.2s ease',
                boxShadow: '0 2px 8px rgba(33, 150, 243, 0.15)',
              }}
            >
              Monthly report
            </Button>
          </Grid>
          <Grid item xs={12}>
            <Button
              fullWidth
              variant="contained"
              startIcon={<SmartToyIcon sx={{ fontSize: 20 }} />}
              onClick={onChat}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                py: 1.25,
                px: 1,
                minHeight: 48,
                fontSize: '0.85rem',
                fontWeight: 700,
                background: 'linear-gradient(135deg, #9c27b0 0%, #e91e63 100%)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #7b1fa2 0%, #c2185b 100%)',
                  transform: 'translateY(-2px)',
                  boxShadow: '0 4px 15px rgba(156, 39, 176, 0.4)',
                },
                transition: 'all 0.3s ease',
                boxShadow: '0 4px 15px rgba(156, 39, 176, 0.3)',
              }}
            >
              AI Assistant
            </Button>
          </Grid>
        </>
      ) : (
        /* Desktop: Original layout */
        <>
          <Grid item xs={12} md={6}>
            <Button
              fullWidth
              variant="outlined"
              startIcon={<ReportIcon />}
              onClick={onReport}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                py: 1.5
              }}
            >
              Monthly report
            </Button>
          </Grid>
          <Grid item xs={12} md={6}>
            <Button
              fullWidth
              variant="contained"
              startIcon={<SmartToyIcon />}
              onClick={onChat}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                py: 1.5,
                background: 'linear-gradient(45deg, #9c27b0 30%, #e91e63 90%)',
                '&:hover': {
                  background: 'linear-gradient(45deg, #7b1fa2 30%, #c2185b 90%)',
                  transform: 'translateY(-2px)',
                  boxShadow: '0 6px 25px rgba(156, 39, 176, 0.5)',
                },
                transition: 'all 0.3s ease',
              }}
            >
              AI Assistant
            </Button>
          </Grid>
        </>
      )}
    </Grid>
  </Box>
);

export default memo(QuickActions);
