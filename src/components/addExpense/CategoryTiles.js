import React from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import CategoryBadge from './CategoryBadge';

/** Step 1 of the card: all categories. */
const CategoryTiles = ({ form, accent }) => {
  const { categories, category, errors, handleCategorySelect } = form;

  return (
    <>
      <Typography
        sx={{
          fontSize: '0.72rem',
          fontWeight: 700,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: errors.category ? 'error.main' : 'text.secondary',
          mb: 1.25,
        }}
      >
        {errors.category || 'Category'}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.25 }}>
        {categories.map((cat) => {
          const selected = category === cat;
          return (
            <ButtonBase
              key={cat}
              aria-pressed={selected}
              onClick={() => handleCategorySelect(cat)}
              sx={{
                flexDirection: 'column',
                gap: 0.75,
                px: 0.5,
                py: 1.5,
                borderRadius: '10px',
                border: '1.5px solid',
                borderColor: selected ? accent : 'divider',
                bgcolor: selected ? alpha(accent, 0.12) : 'background.paper',
                boxShadow: '0 2px 0 -1px rgba(122, 28, 28, 0.14), 0 6px 10px -8px rgba(80, 20, 16, 0.4)',
                fontSize: '0.8125rem',
                fontWeight: selected ? 700 : 500,
                color: selected ? accent : 'text.primary',
                transition: 'background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease',
                WebkitTapHighlightColor: 'transparent',
                '&:active': { transform: 'scale(0.96)' },
              }}
            >
              <CategoryBadge name={cat} size={46} />
              {cat}
            </ButtonBase>
          );
        })}
      </Box>
    </>
  );
};

export default CategoryTiles;
