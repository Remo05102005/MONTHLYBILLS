import React from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { MobileDatePicker } from '@mui/x-date-pickers/MobileDatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { CalendarTodayOutlined as CalendarIcon } from '@mui/icons-material';
import { format, isSameDay } from 'date-fns';
import { blurActive } from './touch';

/** Defaults to today, opens the calendar. */
const DateRow = ({ date, open, accent, onOpenChange, onChange }) => {
  const isToday = isSameDay(date, new Date());

  return (
    <>
      <ButtonBase
        onClick={() => { blurActive(); onOpenChange(true); }}
        aria-label="Change date"
        sx={{
          width: '100%',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 1.75,
          py: 1.5,
          borderRadius: '10px',
          border: '1.5px solid',
          borderColor: 'divider',
          textAlign: 'left',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, color: 'text.secondary' }}>
          <CalendarIcon fontSize="small" />
          <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.secondary' }}>Date</Typography>
        </Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: isToday ? 'text.primary' : accent }}>
          {isToday ? `Today, ${format(date, 'd MMM')}` : format(date, 'EEE, d MMM yyyy')}
        </Typography>
      </ButtonBase>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <MobileDatePicker
          open={open}
          onClose={() => onOpenChange(false)}
          value={date}
          onChange={(d) => { if (d && !isNaN(d)) onChange(d); }}
          slotProps={{ textField: { sx: { display: 'none' } } }}
        />
      </LocalizationProvider>
    </>
  );
};

export default DateRow;
