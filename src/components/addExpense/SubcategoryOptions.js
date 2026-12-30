import React from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import ScrollText from './ScrollText';
import { subOptionSx } from './styles';

/** The subcategories of the picked category, and "New". */
const SubcategoryOptions = ({ form, accent }) => {
  const {
    category, subCategory, customNames, allSubcategories, showCustomSubcategoryInput, longPressFired,
    setShowCustomSubcategoryInput, setCustomSubcategoryError,
    handleOtherSelect, handleSubcategorySelect, startLongPress, cancelLongPress, openDeleteConfirm,
  } = form;

  return (
    <>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: 1,
          mt: 1.5,
          pt: 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        <ButtonBase
          onClick={() => {
            setShowCustomSubcategoryInput(v => !v);
            setCustomSubcategoryError('');
          }}
          sx={{
            ...subOptionSx(accent, showCustomSubcategoryInput),
            borderStyle: 'dashed',
            borderColor: accent,
            color: accent,
            gap: 0.75,
          }}
        >
          <AddIcon sx={{ fontSize: '1.2rem' }} />
          New
        </ButtonBase>
        {allSubcategories.map((name) => {
          const isCustom = customNames.includes(name);
          return (
            <ButtonBase
              key={name}
              aria-pressed={subCategory === name}
              onClick={() => {
                // A long press already opened the delete prompt; do not also select.
                if (longPressFired.current) {
                  longPressFired.current = false;
                  return;
                }
                if (name === 'Other' && category === 'Others') handleOtherSelect();
                else handleSubcategorySelect(name);
              }}
              {...(isCustom
                ? {
                  onPointerDown: () => startLongPress(name),
                  onPointerUp: cancelLongPress,
                  onPointerLeave: cancelLongPress,
                  onPointerCancel: cancelLongPress,
                  onContextMenu: (e) => { e.preventDefault(); openDeleteConfirm(name); },
                }
                // Built-in options never long-press, but they must clear a stale flag left
                // by an earlier long press so their own tap is not swallowed.
                : { onPointerDown: () => { longPressFired.current = false; } })}
              sx={subOptionSx(accent, subCategory === name)}
            >
              <ScrollText title={name} sx={{ font: 'inherit', color: 'inherit' }}>
                {name}
              </ScrollText>
            </ButtonBase>
          );
        })}
      </Box>

      {customNames.length > 0 && (
        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
          Press and hold a subcategory you added to delete it
        </Typography>
      )}
    </>
  );
};

export default SubcategoryOptions;
