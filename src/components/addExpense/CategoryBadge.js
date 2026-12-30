import React from 'react';
import { Box, SvgIcon, useTheme } from '@mui/material';
import { categoryHue, categoryIcons } from '../categoryVisuals';

const CategoryBadge = ({ name, size = 42 }) => {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const hue = categoryHue[name] != null ? categoryHue[name] : 230;
  return (
    <Box
      sx={{
        width: size,
        height: size,
        flex: 'none',
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: `hsl(${hue} ${dark ? 35 : 75}% ${dark ? 24 : 93}%)`,
        color: `hsl(${hue} ${dark ? 70 : 60}% ${dark ? 72 : 38}%)`,
      }}
    >
      <SvgIcon
        viewBox="0 0 24 24"
        sx={{
          fontSize: size * 0.52,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }}
      >
        {categoryIcons[name]}
      </SvgIcon>
    </Box>
  );
};

export default CategoryBadge;
