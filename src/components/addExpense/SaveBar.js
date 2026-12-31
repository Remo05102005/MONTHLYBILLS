import React from 'react';
import { Box, Button } from '@mui/material';
import { formatAmountDisplay } from '../../core/expenseEntry';

/** Stays pinned, so it sits right above the keyboard when one is open. */
const SaveBar = ({ amount, saving, isEdit, accent, onAccent, onSave }) => {
  return (
    <Box sx={{ flex: 'none', px: 2, pt: 1.25, pb: 'max(16px, env(safe-area-inset-bottom, 0px))', borderTop: '1px solid', borderColor: 'divider' }}>
      <Button
        fullWidth
        variant="contained"
        disableElevation
        onClick={onSave}
        disabled={saving}
        sx={{
          height: 54,
          borderRadius: '10px',
          fontWeight: 800,
          fontSize: '1.0625rem',
          bgcolor: accent,
          color: onAccent,
          '&:hover': { bgcolor: accent, filter: 'brightness(0.92)' },
        }}
      >
        {saving ? 'Saving…' : isEdit ? 'Update' : 'Save'}{!saving && amount ? ` · ₹${formatAmountDisplay(amount)}` : ''}
      </Button>
    </Box>
  );
};

export default SaveBar;
