import React from 'react';
import { Typography } from '@mui/material';

// One line of text that scrolls sideways when it is too long, instead of being cut off with "…".
const ScrollText = ({ children, sx, ...rest }) => (
  <Typography
    component="span"
    {...rest}
    sx={{
      display: 'block',
      minWidth: 0,
      maxWidth: '100%',
      overflowX: 'auto',
      whiteSpace: 'nowrap',
      touchAction: 'pan-x',
      scrollbarWidth: 'none',
      '&::-webkit-scrollbar': { display: 'none' },
      ...sx,
    }}
  >
    {children}
  </Typography>
);

export default ScrollText;
