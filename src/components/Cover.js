import React from 'react';
import { Box } from '@mui/material';
import { cloth, emboss, frame, jewel, page, stitches } from '../khata';

/** The top of a page: the cloth cover with the answer on it, and the paper below it with `children`. */
const Cover = ({ cover, children, lotus, sx, ...rest }) => (
  <Box sx={{ ...page, overflow: 'hidden', mb: 2.25, ...sx }} {...rest}>
    <Box sx={{ ...cloth, position: 'relative', '&::before': emboss(...(lotus || [])) }}>
      <Box sx={{ position: 'relative', pb: 1 }}>
        <Box aria-hidden sx={frame()} />
        {['top', 'bottom'].map((edge) => <Box key={edge} aria-hidden sx={{ position: 'absolute', left: 'calc(50% - 15px)', [edge]: 0, width: 30, height: 18, backgroundImage: jewel, transform: 'scale(0.85)' }} />)}
        <Box sx={{ position: 'relative' }}>{cover}</Box>
      </Box>
      <Box aria-hidden sx={{ ...stitches(), position: 'relative' }} />
    </Box>
    {children}
  </Box>
);

export default Cover;
