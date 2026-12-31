import React from 'react';
import { Typography } from '@mui/material';
import { flourish } from '../khata';

/** The title of a part of a page, with a gold line after it. */
const Heading = ({ children, sx, ...rest }) => (
  <Typography variant="h5" component="h2" sx={{ display: 'flex', alignItems: 'center', mb: 1.25, '&::after': flourish, ...sx }} {...rest}>{children}</Typography>
);

export default Heading;
