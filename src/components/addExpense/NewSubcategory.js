import React from 'react';
import { Box, Button, Collapse, TextField } from '@mui/material';
import { alpha } from '@mui/material/styles';

/** Inline "new subcategory" card with Cancel and Add. */
const NewSubcategory = ({ form, accent, onAccent }) => {
  const {
    showCustomSubcategoryInput, customSubcategoryInput, customSubcategoryError, isSavingCustomSubcategory,
    setCustomSubcategoryInput, setCustomSubcategoryError, handleSaveCustomSubcategory, cancelNewSubcategory,
  } = form;

  return (
    <Collapse in={showCustomSubcategoryInput} unmountOnExit>
      <Box
        sx={{
          mt: 1.5,
          p: 1.5,
          borderRadius: '16px',
          border: '1.5px solid',
          borderColor: alpha(accent, 0.5),
          bgcolor: alpha(accent, 0.06),
        }}
      >
        <TextField
          fullWidth
          autoFocus
          label="New subcategory"
          value={customSubcategoryInput}
          onChange={(e) => {
            setCustomSubcategoryInput(e.target.value);
            setCustomSubcategoryError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSaveCustomSubcategory();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              cancelNewSubcategory();
            }
          }}
          inputProps={{ enterKeyHint: 'done', autoCapitalize: 'words' }}
          error={!!customSubcategoryError}
          helperText={customSubcategoryError}
          size="small"
          disabled={isSavingCustomSubcategory}
          sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px', bgcolor: 'background.paper' } }}
        />
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1.25 }}>
          <Button
            onClick={cancelNewSubcategory}
            disabled={isSavingCustomSubcategory}
            sx={{ borderRadius: '12px', color: 'text.secondary', px: 2 }}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={handleSaveCustomSubcategory}
            disabled={isSavingCustomSubcategory}
            sx={{
              borderRadius: '12px',
              px: 2.5,
              bgcolor: accent,
              color: onAccent,
              '&:hover': { bgcolor: accent, filter: 'brightness(0.92)' },
            }}
          >
            {isSavingCustomSubcategory ? 'Adding…' : 'Add'}
          </Button>
        </Box>
      </Box>
    </Collapse>
  );
};

export default NewSubcategory;
