import React from 'react';
import { Box, Typography } from '@mui/material';
import { flowerPaper, page } from '../khata';
import { EmptyPage } from './Pictures';

/** Said on a page of the book when there is nothing to list. */
const Empty = ({ title, children, Picture = EmptyPage, sx, ...rest }) => (
  <Box sx={{ ...page, ...flowerPaper, textAlign: 'center', px: 2, py: 4, ...sx }} {...rest}>
    <Picture size={84} />
    <Typography variant="h6" component="p" sx={{ mt: 0.5 }}>{title}</Typography>
    {children}
  </Box>
);

export default Empty;
