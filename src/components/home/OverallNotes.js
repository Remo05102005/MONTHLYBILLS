import React, { memo } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { ChevronRight as NextIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { fibres, page } from '../../khata';
import { noteParts } from '../../core/notes';
import useNotes from '../../hooks/useNotes';
import { NoteSheet } from '../Pictures';

const SHOWN = 2;

/** The way to the overall notes, with the first lines of the latest ones. */
const OverallNotes = ({ uid }) => {
  const navigate = useNavigate();
  const notes = useNotes(uid) || [];
  return (
    <ButtonBase
      onClick={() => navigate('/notes')}
      sx={{ ...page, backgroundImage: fibres, backgroundPosition: '0 0', backgroundRepeat: 'repeat', transition: 'transform 160ms', width: '100%', mt: 1.5, px: 2, py: 1.5, gap: 1.75, textAlign: 'left', '&:active': { transform: 'translateY(2px)' }, '@media (hover: hover)': { '&:hover': { borderColor: 'primary.main' } } }}
    >
      <NoteSheet size={52} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="span" sx={{ display: 'block', fontWeight: 700, lineHeight: 1.3 }}>Overall notes{notes.length > 0 && ` (${notes.length})`}</Typography>
        {notes.slice(0, SHOWN).map((note) => (
          <Typography key={note.id} component="span" variant="body2" color="text.secondary" noWrap sx={{ display: 'block' }}>{noteParts(note.text).title}</Typography>
        ))}
        {!notes.length && <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block' }}>Things to remember that belong to no day</Typography>}
      </Box>
      <NextIcon color="action" aria-hidden />
    </ButtonBase>
  );
};

export default memo(OverallNotes);
