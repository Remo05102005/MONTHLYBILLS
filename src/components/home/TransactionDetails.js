import React, { useRef } from 'react';
import { Box, Typography, Fab, Dialog, DialogTitle, DialogContent, DialogActions, Fade, Chip, Stack, Tooltip } from '@mui/material';
import {
  Share as ShareIcon,
} from '@mui/icons-material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { format } from 'date-fns';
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
      canvas = await html2canvas(shareRef.current, { backgroundColor: null, useCORS: true });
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
      PaperProps={{ sx: { borderRadius: 3, overflow: 'hidden', boxShadow: 6 }, onClick: (e) => e.stopPropagation() }}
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
      {/* Accent bar */}
      <Box sx={{ height: 6, bgcolor: note ? 'warning.main' : transaction?.type === 'income' ? 'success.main' : 'error.main' }} />
      <div
        ref={shareRef}
        style={{ background: 'white' }}
        onClick={e => {
          // If the click is on the dialog but not on Edit, Delete, or Share buttons, close the popup
          const isActionBtn = e.target.closest('.popup-action-btn');
          if (!isActionBtn) {
            onClose();
          }
        }}
      >
        <DialogTitle sx={{ textAlign: 'center', fontWeight: 700, fontSize: 22, mt: 1 }}>
          {note ? 'Note' : 'Transaction Details'}
          {transaction && !note && (
            <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 0.5 }}>
              {transaction.category}
              {transaction.subCategory && ` / ${transaction.subCategory}`}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent sx={{ p: 3, bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
          {note && (
            <Box sx={{ width: '100%' }}>
              <Typography variant="body2" color="text.secondary" align="center" sx={{ mb: 2 }}>
                {format(new Date(transaction.date), 'dd MMM yyyy, HH:mm')}
              </Typography>
              <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{transaction.description}</Typography>
            </Box>
          )}
          {transaction && !note && (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', gap: 2 }}>
              <Chip
                label={transaction.type === 'income' ? 'Income' : 'Expense'}
                color={transaction.type === 'income' ? 'success' : 'error'}
                sx={{ fontWeight: 700, fontSize: 15, mb: 1 }}
              />
              <Box sx={{
                background: transaction.type === 'income'
                  ? 'linear-gradient(90deg, #e0ffe0, #fff)'
                  : 'linear-gradient(90deg, #ffe0e0, #fff)',
                borderRadius: 2,
                px: 2,
                py: 1,
                textAlign: 'center',
                minWidth: 120,
                boxShadow: 1,
                animation: 'pulse 1.2s infinite alternate',
                mb: 1.5,
              }}>
                <Typography fontWeight={900} color={transaction.type === 'income' ? 'success.main' : 'error.main'} fontSize={28}>
                  ₹{Number(transaction.amount).toLocaleString('en-IN')}
                </Typography>
              </Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {format(new Date(transaction.date), 'dd MMM yyyy, HH:mm')}
              </Typography>
              <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap" sx={{ mb: 1 }}>
                <Chip label={transaction.category} variant="outlined" />
                {transaction.subCategory && <Chip label={transaction.subCategory} variant="outlined" color="default" />}
              </Stack>
              {transaction.description && (
                <Box sx={{ bgcolor: 'grey.100', borderRadius: 1, p: 2, mt: 1, width: '100%', maxWidth: 400, textAlign: 'center', boxSizing: 'border-box' }}>
                  <Typography fontStyle="italic" color="text.secondary">{transaction.description}</Typography>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
      </div>
      <DialogActions sx={{ p: 2, pt: 1, bgcolor: 'background.paper' }}>
        <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'space-between' }}>
          {/* Edit: leftmost */}
          <Tooltip title="Edit">
            <Fab size="small" color="primary" className="popup-action-btn" sx={{ ml: { xs: 0, sm: 2 } }} onClick={e => { e.stopPropagation(); onClose(); onEdit(transaction); }} aria-label={note ? 'Edit note' : 'Edit transaction'}>
              <EditIcon />
            </Fab>
          </Tooltip>
          {/* Delete: center */}
          <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
            <Tooltip title="Delete">
              <Fab size="small" color="error" className="popup-action-btn" onClick={e => { e.stopPropagation(); onClose(); onDelete(transaction); }} aria-label={note ? 'Delete note' : 'Delete transaction'}>
                <DeleteIcon />
              </Fab>
            </Tooltip>
          </Box>
          {/* Share: rightmost */}
          <Tooltip title="Share">
            <Fab size="small" color="secondary" className="popup-action-btn" sx={{ mr: { xs: 0, sm: 2 } }} onClick={async e => { e.stopPropagation(); await handleShare(); }} aria-label={note ? 'Share note' : 'Share transaction'}>
              <ShareIcon />
            </Fab>
          </Tooltip>
        </Box>
      </DialogActions>
    </Dialog>
  );
};

export default TransactionDetails;
