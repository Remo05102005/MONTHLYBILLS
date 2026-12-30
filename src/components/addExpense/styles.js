import { alpha } from '@mui/material/styles';

/** One option in the card. */
export const subOptionSx = (accent, selected) => ({
  height: 46,
  px: 1.5,
  justifyContent: 'flex-start',
  borderRadius: '14px',
  border: '1.5px solid',
  borderColor: selected ? accent : 'divider',
  bgcolor: selected ? alpha(accent, 0.12) : 'background.paper',
  color: selected ? accent : 'text.primary',
  fontSize: '0.875rem',
  fontWeight: selected ? 700 : 500,
  textAlign: 'left',
  overflow: 'hidden',
  userSelect: 'none',
  WebkitTouchCallout: 'none',
  WebkitTapHighlightColor: 'transparent',
  transition: 'background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease',
  '&:active': { transform: 'scale(0.97)' },
});
