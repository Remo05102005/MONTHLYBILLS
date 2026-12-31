import React, { memo } from 'react';
import { Box, ButtonBase } from '@mui/material';
import { fibres, page } from '../../khata';
import { Book, Chart } from '../Pictures';

/** What else there is for this month. The assistant is in the menu. */
const QuickActions = ({ onChart, onReport }) => (
  <Box sx={{ mt: 2.25, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
    {[['View Analytics', Chart, onChart], ['Monthly report', Book, onReport]].map(([name, Picture, open]) => (
      <ButtonBase
        key={name}
        onClick={open}
        sx={{ ...page, backgroundImage: fibres, backgroundPosition: '0 0', backgroundRepeat: 'repeat', transition: 'transform 160ms', flexDirection: 'column', gap: 0.75, px: 1, py: 1.75, fontSize: '1rem', fontWeight: 700, lineHeight: 1.25, '&:active': { transform: 'translateY(2px)' }, '@media (hover: hover)': { '&:hover': { borderColor: 'primary.main' } } }}
      >
        <Picture size={60} />
        {name}
      </ButtonBase>
    ))}
  </Box>
);

export default memo(QuickActions);
