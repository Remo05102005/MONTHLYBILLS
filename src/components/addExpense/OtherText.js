import React from 'react';
import { TextField } from '@mui/material';

/** Free text for "Others › Other". */
const OtherText = ({ form }) => {
  const { otherTapped, otherTextValue, errors, setOtherTextValue, setTouched, setErrors, setPickerStep } = form;

  return (
    <TextField
      fullWidth
      autoFocus={otherTapped}
      label="What was it for?"
      value={otherTextValue}
      onChange={(e) => {
        setOtherTextValue(e.target.value);
        setTouched(true);
        setErrors(prev => ({ ...prev, subCategory: '' }));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.target.blur();
          if (otherTextValue.trim()) setPickerStep('summary');
        }
      }}
      inputProps={{ enterKeyHint: 'done', autoCapitalize: 'words' }}
      error={!!errors.subCategory}
      placeholder="e.g., Restaurant dinner"
      size="small"
      sx={{ '& .MuiOutlinedInput-root': { borderRadius: '14px' }, mt: 1.5 }}
    />
  );
};

export default OtherText;
