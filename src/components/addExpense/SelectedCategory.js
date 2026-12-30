import React from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import CategoryBadge from './CategoryBadge';
import ScrollText from './ScrollText';

/** The picked category as one row at the top of the card. "Change" brings the 9 tiles back. */
const SelectedCategory = ({ form, accent }) => {
  const { category, subCategory, otherTextValue, errors, pickerStep, allSubcategories, setPickerStep } = form;
  const summarySub = subCategory === 'Other'
    ? (otherTextValue.trim() || 'Other')
    : subCategory;

  return (
    <ButtonBase
      onClick={() => setPickerStep('categories')}
      aria-label="Change category"
      sx={{ width: '100%', justifyContent: 'flex-start', gap: 1.5, textAlign: 'left', borderRadius: '14px' }}
    >
      <CategoryBadge name={category} size={42} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <ScrollText sx={{ fontWeight: 700, lineHeight: 1.25 }}>{category}</ScrollText>
        {pickerStep === 'subcategories' ? (
          <Typography
            variant="body2"
            sx={{ lineHeight: 1.3, color: errors.subCategory ? 'error.main' : 'text.secondary', fontWeight: errors.subCategory ? 600 : 400 }}
            noWrap
          >
            {errors.subCategory || (allSubcategories.length === 0 ? 'Add a subcategory (optional)' : 'Choose a subcategory')}
          </Typography>
        ) : (
          summarySub && (
            <ScrollText variant="body2" title={summarySub} sx={{ lineHeight: 1.3, color: 'text.secondary' }}>{summarySub}</ScrollText>
          )
        )}
      </Box>
      <Typography variant="body2" sx={{ fontWeight: 700, color: accent }}>Change</Typography>
    </ButtonBase>
  );
};

export default SelectedCategory;
