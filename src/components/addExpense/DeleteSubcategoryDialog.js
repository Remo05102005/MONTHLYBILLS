import React from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { Delete as DeleteIcon } from '@mui/icons-material';

/** Asked before a subcategory that the person added is deleted. */
const DeleteSubcategoryDialog = ({ open, name, onCancel, onDelete }) => {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2,
          margin: 2,
        },
      }}
    >
      <DialogTitle sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        pb: 1,
        color: 'error.main'
      }}>
        <DeleteIcon color="error" />
        <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
          Delete Subcategory
        </Typography>
      </DialogTitle>
      <DialogContent>
        <Typography variant="body1" sx={{ mb: 1 }}>
          Are you sure you want to delete this subcategory?
        </Typography>
        <Box sx={{
          p: 1.5,
          bgcolor: 'action.hover',
          borderRadius: 1,
          border: '1px solid',
          borderColor: 'divider'
        }}>
          <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'error.main' }}>
            "{name}"
          </Typography>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
          This action cannot be undone.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ p: 2, gap: 1 }}>
        <Button
          onClick={onCancel}
          color="inherit"
          variant="outlined"
          size="small"
          sx={{ textTransform: 'none', flex: 1 }}
        >
          Cancel
        </Button>
        <Button
          onClick={onDelete}
          variant="contained"
          color="error"
          size="small"
          startIcon={<DeleteIcon />}
          sx={{
            textTransform: 'none',
            fontWeight: 'bold',
            flex: 1
          }}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default DeleteSubcategoryDialog;
