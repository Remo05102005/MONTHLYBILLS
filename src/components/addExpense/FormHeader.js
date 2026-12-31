import React, { useRef } from 'react';
import { Box, ButtonBase, IconButton } from '@mui/material';
import { Close as CloseIcon } from '@mui/icons-material';
import { PAPER, cloth, stitchedEdge } from '../../khata';

const CLOTH_TINT = 'rgba(255, 249, 243, 0.14)';

/** Expense, Income or Note, and close. A swipe up here closes too. */
const FormHeader = ({ transactionType, types, onTypeChange, onClose }) => {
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
      sx={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 1.25, px: 2, pt: 1.25, pb: '34px', position: 'relative', ...cloth, '&::after': stitchedEdge() }}
    >
      <Box
        role="tablist"
        sx={{ flex: 1, display: 'flex', p: '3px', borderRadius: '10px', bgcolor: CLOTH_TINT }}
      >
        {types.map((type) => {
          const selected = transactionType === type;
          const typeColor = { income: 'success.main', note: 'warning.main' }[type] || 'primary.main';
          return (
            <ButtonBase
              key={type}
              role="tab"
              aria-selected={selected}
              onClick={() => onTypeChange(type)}
              sx={{
                flex: 1,
                py: 1.1,
                borderRadius: '7px',
                fontWeight: 700,
                fontSize: '0.9375rem',
                textTransform: 'capitalize',
                color: selected ? typeColor : 'inherit',
                bgcolor: selected ? PAPER : 'transparent',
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
        sx={{ width: 44, height: 44, bgcolor: CLOTH_TINT, color: 'inherit', '&:hover': { bgcolor: 'rgba(255, 249, 243, 0.24)' } }}
      >
        <CloseIcon />
      </IconButton>
    </Box>
  );
};

export default FormHeader;
