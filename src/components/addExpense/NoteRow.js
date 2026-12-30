import React, { useRef } from 'react';
import { Box, InputBase } from '@mui/material';
import { Notes as NotesIcon } from '@mui/icons-material';

/** A row that is the field itself. One tap types; nothing opens until it is tapped. */
const NoteRow = ({ value, accent, onChange }) => {
  const noteRef = useRef(null);

  return (
    <Box
      data-keep-keyboard
      onClick={() => noteRef.current && noteRef.current.focus()}
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1.5,
        px: 1.75,
        py: 1.5,
        borderRadius: '16px',
        border: '1.5px solid',
        borderColor: 'divider',
        cursor: 'text',
        transition: 'border-color 0.15s ease',
        '&:focus-within': { borderColor: accent },
      }}
    >
      <NotesIcon fontSize="small" sx={{ color: 'text.secondary', mt: '1px' }} />
      <InputBase
        inputRef={noteRef}
        fullWidth
        multiline
        maxRows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          setTimeout(() => {
            if (noteRef.current) noteRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }, 350);
        }}
        placeholder="Add a note"
        inputProps={{ 'aria-label': 'Note', autoCapitalize: 'sentences' }}
        sx={{ fontSize: '0.875rem', fontWeight: 500, alignItems: 'flex-start', p: 0, lineHeight: 1.5 }}
      />
    </Box>
  );
};

export default NoteRow;
