import React, { Suspense } from 'react';
import { Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, IconButton } from '@mui/material';
import {
  Share as ShareIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { format } from 'date-fns';
import Loader from '../Loader';
import { DISPLAY, ON_CLOTH, PAPER, cloth, stitchedEdge } from '../../khata';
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
      tempContainer.style.width = `${graphContainer.offsetWidth}px`;
      tempContainer.style.backgroundColor = PAPER;
      tempContainer.style.boxSizing = 'border-box';
      tempContainer.style.fontFamily = 'Anek, sans-serif';
      
      // Clone the graph container
      const graphClone = graphContainer.cloneNode(true);
      tempContainer.appendChild(graphClone);
      document.body.appendChild(tempContainer);

      // Wait for the clone to be fully rendered
      await new Promise(resolve => setTimeout(resolve, 500));

      // Capture the graph as an image
      const { default: html2canvas } = await loadOrReload(() => import('html2canvas'));
      const canvas = await html2canvas(tempContainer, {
        backgroundColor: PAPER,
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
      <DialogTitle component="div" sx={{ ...cloth, position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: '38px', '&::after': stitchedEdge() }}>
        <Box>
          <Typography variant="h6" component="h2" sx={{ lineHeight: 1.25 }}>Expenditure Analysis</Typography>
          <Typography variant="body2" sx={{ color: ON_CLOTH }}>{format(month, 'MMMM yyyy')}</Typography>
        </Box>
        <IconButton onClick={onClose} color="inherit" aria-label="Close" edge="end"><CloseIcon /></IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: isMobile ? 2 : 3 }}>
        <Box sx={{ height: isMobile ? 280 : 380, width: '100%', mt: 2, mb: 2 }}>
          <Suspense fallback={<Box sx={{ height: '100%', display: 'grid', placeItems: 'center' }}><Loader /></Box>}>
            <ExpenditureChart data={chart} isMobile={isMobile} />
          </Suspense>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', columnGap: 3, borderTop: '2px solid', borderColor: 'primary.main' }}>
          {[
            ['Total', `₹${Math.round(statistics.expenses).toLocaleString('en-IN')}`],
            ['Highest day', `₹${Math.round(statistics.maxDailyExpense).toLocaleString('en-IN')}`],
            ['Average day', `₹${Math.round(statistics.avgDailyExpense).toLocaleString('en-IN')}`],
            ['Active days', statistics.activeDays],
          ].map(([name, value]) => (
            <Box key={name} sx={{ py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Typography variant="body2" color="text.secondary">{name}</Typography>
              <Typography sx={{ fontFamily: DISPLAY, fontSize: '1.25rem', lineHeight: 1.3 }}>{value}</Typography>
            </Box>
          ))}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>Tap a point for that day.</Typography>
      </DialogContent>

      <DialogActions sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button onClick={onClose} sx={{ minHeight: 44, px: 2 }}>Close</Button>
        <Button onClick={handleGraphShare} variant="contained" startIcon={<ShareIcon />} sx={{ minHeight: 44, px: 3 }}>Share Image</Button>
      </DialogActions>
    </Dialog>
  );
};

export default MonthChartDialog;
