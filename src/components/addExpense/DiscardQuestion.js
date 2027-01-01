import React from 'react';
import { Box, Button, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';

/** Asked before an entry that is not saved is thrown away. */
const DiscardQuestion = ({ what = 'entry', onKeep, onDiscard }) => {
  const theme = useTheme();

  return (
    <Box
      sx={{
        flex: 'none',
        mx: 2,
        mt: 1.25,
        px: 1.5,
        py: 1.25,
        borderRadius: '8px',
        bgcolor: alpha(theme.palette.error.main, 0.12),
        display: 'flex',
        alignItems: 'center',
        gap: 1,
      }}
    >
      <Typography variant="body2" sx={{ flex: 1, fontWeight: 500 }}>
        Discard {what === 'changes' ? 'these' : 'this'} {what}?
      </Typography>
      <Button size="small" onClick={onKeep} sx={{ borderRadius: '8px', color: 'text.primary' }}>
        Keep editing
      </Button>
      <Button
        size="small"
        variant="contained"
        color="error"
        disableElevation
        onClick={onDiscard}
        sx={{ borderRadius: '8px' }}
      >
        Discard
      </Button>
    </Box>
  );
};

export default DiscardQuestion;
