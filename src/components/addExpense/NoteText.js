import React from 'react';
import { InputBase, Typography } from '@mui/material';

/** The words of a note. It grows with what is typed. */
const NoteText = ({ value, error, accent, fieldBg, onChange }) => (
  <div>
    <InputBase
      fullWidth
      multiline
      minRows={6}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Write about this day, such as an investment or something to remember"
      inputProps={{ 'aria-label': 'Note text', autoCapitalize: 'sentences' }}
      sx={{
        px: 2,
        py: 1.75,
        borderRadius: '22px',
        bgcolor: fieldBg,
        border: '2px solid',
        borderColor: error ? 'error.main' : 'transparent',
        fontSize: '1rem',
        lineHeight: 1.5,
        '&.Mui-focused': { bgcolor: 'background.paper', borderColor: error ? 'error.main' : accent },
      }}
    />
    {error && (
      <Typography variant="body2" sx={{ mt: 1, textAlign: 'center', fontWeight: 500, color: 'error.main' }}>{error}</Typography>
    )}
  </div>
);

export default NoteText;
