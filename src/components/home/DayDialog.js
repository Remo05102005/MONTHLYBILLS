import React from 'react';
import { Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, Fade, IconButton } from '@mui/material';
import {
  Share as ShareIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { format, parseISO } from 'date-fns';
import { DISPLAY, ON_CLOTH, cloth, fold, stitchedEdge } from '../../khata';
import { loadOrReload } from '../../utils/lazyPage';
import { countText, isIncome, isNote } from '../../utils/monthReport';

const rupees = (value) => `${value < 0 ? '-' : ''}₹${Math.abs(Math.round(Number(value) || 0)).toLocaleString('en-IN')}`;

// 'yyyy-MM-dd' as a day here, and not as midnight in London.
const toDay = (date) => (typeof date === 'string' ? parseISO(date) : date);

const nameOf = (day) => {
  try {
    return format(toDay(day.date), 'dd MMM yyyy');
  } catch (e) {
    return 'Invalid Date';
  }
};

/** The records of one day, with a PDF of them. */
const DayDialog = ({ open, day, isMobile, onClose, onPdf, onDone, onError }) => {
  const handleDayShare = async () => {
    if (!day) return;
    
    try {
      // Show loading state
      onDone('Generating PDF...');

      const { default: dayPdf } = await loadOrReload(() => import('../../utils/dayPdf'));
      const preview = dayPdf(day);
      // Show the summary in the preview; download/share happens from there
      onDone(null);
      onPdf(preview);

    } catch (err) {
      console.error('PDF generation error:', err);
      onError(`Failed to generate PDF: ${err.message}`);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      fullScreen={isMobile}
      TransitionComponent={Fade}
      PaperProps={{ sx: { overflow: 'hidden', maxHeight: isMobile ? undefined : '90vh' } }}
      BackdropProps={{
        onClick: (e) => {
          if (e.target.classList.contains('MuiBackdrop-root')) {
            onClose();
          }
        },
      }}
    >
      <DialogTitle component="div" sx={{ ...cloth, position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', pt: 'max(16px, env(safe-area-inset-top))', pb: '38px', '&::after': stitchedEdge() }}>
        <Box>
          <Typography variant="h6" component="h2" sx={{ fontSize: '1.5rem', lineHeight: 1.25 }}>{day && day.date && nameOf(day)}</Typography>
          <Typography variant="body2" sx={{ color: ON_CLOTH }}>{day && countText(day.transactions)}</Typography>
        </Box>
        <IconButton onClick={onClose} color="inherit" aria-label="Close this day" edge="end"><CloseIcon /></IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 0 }}>
        {day && !day.transactions.every(isNote) && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderBottom: '2px solid', borderColor: 'primary.main', backgroundImage: `${fold('33.33%')}, ${fold('66.66%')}` }}>
            {[
              ['Income', day.dayIncome, 'success.main'],
              ['Expense', day.dayExpense, 'primary.main'],
              ['Balance', day.dayIncome - day.dayExpense, 'text.primary'],
            ].map(([name, value, color]) => (
              <Box key={name} sx={{ px: 1, py: 1.5, textAlign: 'center', minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary">{name}</Typography>
                <Typography sx={{ fontFamily: DISPLAY, fontSize: '1.1875rem', lineHeight: 1.3, color, overflowWrap: 'anywhere' }}>{rupees(value)}</Typography>
              </Box>
            ))}
          </Box>
        )}
        {day && day.transactions.map((t) => (
          <Box key={t.id} sx={{ display: 'flex', gap: 1.5, px: { xs: 2, sm: 3 }, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary" sx={{ flex: 'none', width: 40, pt: '2px' }}>{format(new Date(t.date), 'HH:mm')}</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere', color: isNote(t) ? 'warning.main' : undefined }}>
                {isNote(t) ? 'Note' : t.subCategory ? `${t.category} - ${t.subCategory}` : t.category}
              </Typography>
              {t.description && (
                <Typography variant={isNote(t) ? 'body1' : 'body2'} color={isNote(t) ? 'text.primary' : 'text.secondary'} sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.description}</Typography>
              )}
            </Box>
            {!isNote(t) && (
              <Typography sx={{ flex: 'none', fontWeight: 700, color: isIncome(t) ? 'success.main' : 'text.primary' }}>{isIncome(t) && '+'}{rupees(t.amount)}</Typography>
            )}
          </Box>
        ))}
        {day && !day.transactions.length && <Typography color="text.secondary" align="center" sx={{ py: 5 }}>No transactions for this day</Typography>}
      </DialogContent>

      <DialogActions sx={{ p: 2, pb: 'max(16px, env(safe-area-inset-bottom))', borderTop: '1px solid', borderColor: 'divider', gap: 1 }}>
        <Button onClick={onClose} sx={{ minHeight: 48, px: 3 }}>Close</Button>
        <Button onClick={handleDayShare} variant="contained" startIcon={<ShareIcon />} sx={{ minHeight: 48, flex: { xs: 1, sm: 'none' }, px: 3 }}>
          {isMobile ? 'Share PDF' : 'Download PDF'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default DayDialog;
