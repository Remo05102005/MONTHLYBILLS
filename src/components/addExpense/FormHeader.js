import React, { useRef } from 'react';
import { Box, ButtonBase, IconButton, useTheme } from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';

/** Expense, Income or Note, and close. A swipe up here closes too. */
const FormHeader = ({ transactionType, types, fieldBg, onTypeChange, onClose }) => {
  const theme = useTheme();
  const swipeStartY = useRef(null);

  // Swipe up on the header to dismiss, like pushing the island back up.
  const handleSwipeStart = (e) => {
    swipeStartY.current = e.touches[0].clientY;
  };
  const handleSwipeEnd = (e) => {
    if (swipeStartY.current == null) return;
    const dy = e.changedTouches[0].clientY - swipeStartY.current;
    swipeStartY.current = null;
    if (dy < -50) onClose();
  };

  return (
    <Box
      onTouchStart={handleSwipeStart}
      onTouchEnd={handleSwipeEnd}
      sx={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 1.25, px: 2, pt: 2, pb: 0.5 }}
    >
      <Box
        role="tablist"
        sx={{ flex: 1, display: 'flex', p: '3px', borderRadius: '16px', bgcolor: fieldBg }}
      >
        {types.map((type) => {
          const selected = transactionType === type;
          const typeColor = { income: theme.palette.success.main, note: theme.palette.warning.main }[type] || theme.palette.primary.main;
          return (
            <ButtonBase
              key={type}
              role="tab"
              aria-selected={selected}
              onClick={() => onTypeChange(type)}
              sx={{
                flex: 1,
                py: 1.1,
                borderRadius: '13px',
                fontWeight: 700,
                fontSize: '0.9375rem',
                textTransform: 'capitalize',
                color: selected ? theme.palette.getContrastText(typeColor) : 'text.secondary',
                bgcolor: selected ? typeColor : 'transparent',
                transition: 'background-color 0.2s ease, color 0.2s ease',
              }}
            >
              {type}
            </ButtonBase>
          );
        })}
      </Box>
      <IconButton
        onClick={onClose}
        aria-label="Close"
        sx={{ width: 44, height: 44, bgcolor: fieldBg, color: 'text.secondary' }}
      >
        <CloseIcon />
      </IconButton>
    </Box>
  );
};

export default FormHeader;
