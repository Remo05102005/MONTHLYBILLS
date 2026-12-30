import React, { Suspense } from 'react';
import { Box, Typography, Button, CircularProgress, Dialog, DialogTitle, DialogContent, DialogActions, Chip, IconButton } from '@mui/material';
import {
  Share as ShareIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { format } from 'date-fns';
import lazyPage, { loadOrReload } from '../../utils/lazyPage';

// The chart library is large, and not needed for the first screen.
const ExpenditureChart = lazyPage(() => import('../ExpenditureChart'));
export const preloadChart = () => ExpenditureChart.preload();

/** Money spent on each day of the month, as a chart that can be shared as a picture. */
const MonthChartDialog = ({ open, month, chart, statistics, isMobile, onClose, onDone, onError }) => {
  // Handle graph sharing as image
  const handleGraphShare = async () => {
    let tempContainer = null;
    try {
      // Find the graph container element
      const graphContainer = document.querySelector('.MuiDialog-root .MuiDialogContent-root');
      if (!graphContainer) {
        onError('Graph not found. Please try again.');
        return;
      }

      // Create a temporary container to capture the graph with its background
      tempContainer = document.createElement('div');
      tempContainer.style.position = 'fixed';
      tempContainer.style.top = '0';
      tempContainer.style.left = '0';
      tempContainer.style.zIndex = '-9999';
      tempContainer.style.width = '800px';
      tempContainer.style.height = '500px';
      tempContainer.style.backgroundColor = 'white';
      tempContainer.style.padding = '20px';
      tempContainer.style.boxSizing = 'border-box';
      tempContainer.style.fontFamily = 'Arial, sans-serif';
      
      // Clone the graph container
      const graphClone = graphContainer.cloneNode(true);
      tempContainer.appendChild(graphClone);
      document.body.appendChild(tempContainer);

      // Wait for the clone to be fully rendered
      await new Promise(resolve => setTimeout(resolve, 500));

      // Capture the graph as an image
      const { default: html2canvas } = await loadOrReload(() => import('html2canvas'));
      const canvas = await html2canvas(tempContainer, {
        backgroundColor: 'white',
        scale: 2, // Higher resolution
        useCORS: true,
        allowTaint: true
      });

      // Convert canvas to blob
      const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/png', 0.9); });
      if (!blob) {
        onError('Failed to create image. Please try again.');
        return;
      }

      // Create a filename
      const dateStr = format(month, 'yyyy-MM');
      const fileName = `expenditure-analysis-${dateStr}.png`;

      // Check if Web Share API is available (mobile devices)
      if (navigator.share && navigator.canShare) {
        try {
          // Create a File object for sharing
          const file = new File([blob], fileName, { type: 'image/png' });
          
          // Check if we can share this file
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: 'Expenditure Analysis',
              text: `Expenditure analysis for ${format(month, 'MMMM yyyy')}`,
              files: [file]
            });
            
            onDone('Graph shared successfully! 📱');
            return;
          }
        } catch (shareError) {
          if (shareError.name === 'AbortError') return; // the share window was closed: they do not want it
          console.log('Web Share API failed, falling back to download:', shareError);
        }
      }

      // Fallback to download if Web Share API is not available or fails
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 60 * 1000); // some browsers read it only after the click
      
      onDone('Graph downloaded successfully! 📱');
    } catch (err) {
      console.error('Graph sharing error:', err);
      onError(`Failed to share graph: ${err.message}`);
    } finally {
      tempContainer?.remove();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 3,
          overflow: 'hidden',
          maxWidth: isMobile ? '95vw' : '900px',
          maxHeight: isMobile ? '90vh' : '80vh'
        }
      }}
      BackdropProps={{
        onClick: (e) => {
          if (e.target.classList.contains('MuiBackdrop-root')) {
            onClose();
          }
        },
      }}
    >
      <DialogTitle sx={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        pb: 1,
        bgcolor: 'primary.main',
        color: 'white'
      }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 'bold', fontSize: isMobile ? '16px' : '18px' }}>
            Expenditure Analysis
          </Typography>
          <Typography variant="body2" sx={{ opacity: 0.9, fontSize: isMobile ? '11px' : '12px' }}>
            {format(month, 'MMMM yyyy')}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <IconButton 
            onClick={onClose} 
            sx={{ color: 'white' }}
            size="small"
          >
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ p: isMobile ? 2 : 3, bgcolor: 'background.paper' }}>
        {/* Professional Recharts Graph */}
        <Box sx={{ 
          height: isMobile ? 300 : 400, 
          width: '100%',
          mb: 2
        }}>
          <Suspense fallback={<Box sx={{ height: '100%', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>}>
            <ExpenditureChart data={chart} isMobile={isMobile} />
          </Suspense>
        </Box>

        {/* Graph Stats */}
        <Box sx={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          mt: 1,
          pt: 1,
          borderTop: '1px solid',
          borderColor: 'divider',
          flexWrap: 'wrap',
          gap: 1
        }}>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Chip 
              label={`Max: ₹${Math.round(statistics.maxDailyExpense).toLocaleString('en-IN')}`}
              variant="outlined"
              size="small"
              color="error"
              sx={{ fontSize: isMobile ? '10px' : '11px' }}
            />
            <Chip 
              label={`Avg: ₹${Math.round(statistics.avgDailyExpense).toLocaleString('en-IN')}`}
              variant="outlined"
              size="small"
              color="warning"
              sx={{ fontSize: isMobile ? '10px' : '11px' }}
            />
            <Chip 
              label={`Days: ${statistics.activeDays}`}
              variant="outlined"
              size="small"
              color="info"
              sx={{ fontSize: isMobile ? '10px' : '11px' }}
            />
            <Chip 
              label={`Total: ₹${Math.round(statistics.expenses).toLocaleString('en-IN')}`}
              variant="outlined"
              size="small"
              color="primary"
              sx={{ fontSize: isMobile ? '10px' : '11px' }}
            />
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: isMobile ? '10px' : '12px' }}>
            Click points to view day details
          </Typography>
        </Box>
      </DialogContent>

      {/* Graph Modal Actions */}
      <DialogActions sx={{ 
        p: isMobile ? 2 : 3, 
        bgcolor: 'background.paper',
        justifyContent: 'space-between',
        borderTop: '1px solid',
        borderColor: 'divider'
      }}>
        <Button 
          onClick={onClose} 
          color="inherit"
          sx={{ 
            textTransform: 'none',
            fontSize: isMobile ? '12px' : '14px',
            fontWeight: 600
          }}
        >
          Close
        </Button>
        <Button 
          onClick={handleGraphShare} 
          variant="contained" 
          startIcon={<ShareIcon />}
          sx={{ 
            textTransform: 'none',
            fontSize: isMobile ? '12px' : '14px',
            fontWeight: 600,
            bgcolor: '#1976d2',
            '&:hover': {
              bgcolor: '#1565c0'
            },
            px: isMobile ? 2 : 3,
            py: isMobile ? 1 : 1.25
          }}
        >
          {isMobile ? '📱 Share Image' : 'Share Image'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default MonthChartDialog;
