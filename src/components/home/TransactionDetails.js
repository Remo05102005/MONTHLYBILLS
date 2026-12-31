import React, { useRef } from 'react';
import { Box, Button, Typography, Dialog, DialogTitle, DialogContent, DialogActions, Fade } from '@mui/material';
import {
  Share as ShareIcon,
} from '@mui/icons-material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { format } from 'date-fns';
import { DISPLAY, PAPER, cloth, stitches, plainFoil } from '../../khata';
import { loadOrReload } from '../../utils/lazyPage';
import { isNote } from '../../utils/monthReport';

/** One record, with what can be done with it. */
const TransactionDetails = ({ open, transaction, onClose, onEdit, onDelete, onDone, onError }) => {
  const shareRef = useRef();
  const note = !!transaction && isNote(transaction);

  const handleShare = async () => {
    if (!shareRef.current) return;
    let canvas;
    try {
      const { default: html2canvas } = await loadOrReload(() => import('html2canvas'));
      canvas = await html2canvas(shareRef.current, { backgroundColor: PAPER, useCORS: true });
    } catch (err) {
      console.error('Error making the picture:', err);
      onError('Could not make the picture. Check your internet and try again.');
      return;
    }
    canvas.toBlob(async (blob) => {
      if (blob && navigator.clipboard) {
        try {
          await navigator.clipboard.write([
            new window.ClipboardItem({ 'image/png': blob })
          ]);
          onDone('Image copied to clipboard!');
        } catch (err) {
          onError('Failed to copy image.');
        }
      } else {
        onError('Clipboard not supported.');
      }
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      TransitionComponent={Fade}
      PaperProps={{ sx: { overflow: 'hidden' }, onClick: (e) => e.stopPropagation() }}
      BackdropProps={{
        onClick: (e) => {
          // Only close if not clicking inside the dialog or on action buttons
          if (e.target.classList.contains('MuiBackdrop-root')) {
            onClose();
          }
        },
        style: { cursor: 'pointer' },
      }}
    >
      <div
        ref={shareRef}
        style={{ background: PAPER }}
        onClick={onClose}
      >
        {/* A voucher: the head of cloth, then the entry line by line */}
        <Box sx={{ ...cloth, textAlign: 'center' }}>
          <DialogTitle sx={{ pt: 2.5, pb: 0, fontSize: '1.125rem', background: 'none', '&::after': { display: 'none' } }}>{note ? 'Note' : 'Transaction Details'}</DialogTitle>
          {transaction && !note && (
            <Typography sx={{ fontFamily: DISPLAY, ...plainFoil, fontSize: '3rem', lineHeight: 1.25, px: 2, pb: 1, overflowWrap: 'anywhere' }}>
              {transaction.type === 'income' && '+'}₹{Number(transaction.amount).toLocaleString('en-IN')}
            </Typography>
          )}
          <Box aria-hidden sx={{ ...stitches(), mt: note ? 1.5 : 0 }} />
        </Box>
        <DialogContent sx={{ px: 3, py: 2 }}>
          {note && (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{format(new Date(transaction.date), 'dd MMM yyyy, HH:mm')}</Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '1.0625rem', lineHeight: 1.6 }}>{transaction.description}</Typography>
            </>
          )}
          {transaction && !note && [
            ['Type', transaction.type === 'income' ? 'Income' : 'Expense', transaction.type === 'income' ? 'success.main' : 'primary.main'],
            ['Category', transaction.category],
            ['Subcategory', transaction.subCategory],
            ['Date', format(new Date(transaction.date), 'dd MMM yyyy, HH:mm')],
            ['Note', transaction.description],
          ].filter(([, value]) => value).map(([name, value, color], i) => (
            <Box key={name} sx={{ display: 'flex', justifyContent: 'space-between', gap: 3, py: 1.25, borderTop: i ? '1px solid' : 0, borderColor: 'divider' }}>
              <Typography color="text.secondary">{name}</Typography>
              <Typography sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', color }}>{value}</Typography>
            </Box>
          ))}
        </DialogContent>
      </div>
      <DialogActions sx={{ px: 2, pb: 2, pt: 0, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, '& > :not(style) ~ :not(style)': { ml: 0 } }}>
        <Button variant="outlined" startIcon={<EditIcon />} onClick={() => { onClose(); onEdit(transaction); }} aria-label={note ? 'Edit note' : 'Edit transaction'}>Edit</Button>
        <Button variant="outlined" startIcon={<ShareIcon />} onClick={handleShare} aria-label={note ? 'Share note' : 'Share transaction'}>Share</Button>
        <Button variant="outlined" color="error" startIcon={<DeleteIcon />} onClick={() => { onClose(); onDelete(transaction); }} aria-label={note ? 'Delete note' : 'Delete transaction'}>Delete</Button>
      </DialogActions>
    </Dialog>
  );
};

export default TransactionDetails;
