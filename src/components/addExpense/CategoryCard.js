import React from 'react';
import { Box, ButtonBase } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import CategoryTiles from './CategoryTiles';
import NewSubcategory from './NewSubcategory';
import OtherText from './OtherText';
import SelectedCategory from './SelectedCategory';
import SubcategoryOptions from './SubcategoryOptions';
import { subOptionSx } from './styles';

/**
 * Category and subcategory live in ONE card. It starts as the 9 category tiles; once one is
 * picked the tiles are replaced by that category, with its subcategories inside the same card.
 */
const CategoryCard = ({ form, accent, onAccent }) => {
  const {
    category, errors, pickerStep, showOtherTextBox, allSubcategories,
    setPickerStep, setShowCustomSubcategoryInput, setCustomSubcategoryError,
  } = form;

  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: '22px',
        border: '1.5px solid',
        borderColor: errors.category || errors.subCategory ? 'error.main' : 'divider',
        bgcolor: 'background.paper',
        transition: 'border-color 0.15s ease',
      }}
    >
      <Box
        key={pickerStep}
        sx={{
          '@keyframes pickerIn': {
            from: { opacity: 0, transform: 'translateY(6px)' },
            to: { opacity: 1, transform: 'none' },
          },
          animation: 'pickerIn 0.18s ease',
        }}
      >
        {pickerStep === 'categories' && <CategoryTiles form={form} accent={accent} />}

        {pickerStep === 'subcategories' && category && (
          <>
            <SelectedCategory form={form} accent={accent} />
            <SubcategoryOptions form={form} accent={accent} />
            {category === 'Others' && showOtherTextBox && <OtherText form={form} />}
            <NewSubcategory form={form} accent={accent} onAccent={onAccent} />
          </>
        )}

        {/* What was picked, collapsed to one row */}
        {pickerStep === 'summary' && category && (
          <>
            <SelectedCategory form={form} accent={accent} />
            {/* A category with no subcategories yet would otherwise offer no way to add one. */}
            {allSubcategories.length === 0 && (
              <ButtonBase
                onClick={() => {
                  setPickerStep('subcategories');
                  setShowCustomSubcategoryInput(true);
                  setCustomSubcategoryError('');
                }}
                sx={{
                  ...subOptionSx(accent, false),
                  width: '100%',
                  mt: 1.5,
                  gap: 0.75,
                  justifyContent: 'center',
                  borderStyle: 'dashed',
                  borderColor: accent,
                  color: accent,
                }}
              >
                <AddIcon sx={{ fontSize: '1.2rem' }} />
                Add a subcategory
              </ButtonBase>
            )}
          </>
        )}
      </Box>
    </Box>
  );
};

export default CategoryCard;
