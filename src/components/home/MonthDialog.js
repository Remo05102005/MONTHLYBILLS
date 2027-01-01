import React, { useState } from 'react';
import { Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import { format, startOfMonth, addMonths } from 'date-fns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

const isMonth = (date) => !!date && !isNaN(date);

/** Picks the month that Home shows. Home follows at once, and Cancel goes back to the month from before. */
const MonthDialog = ({ open, month, onChange, onClose }) => {
  const [before, setBefore] = useState(month);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setBefore(month);
  }
  const cancel = () => { onChange(before); onClose(); };

  return <Dialog
    open={open} 
    onClose={onClose} 
    maxWidth="xs" 
    fullWidth
  >
    <DialogTitle sx={{ textAlign: 'center' }}>
      Select Month & Year
    </DialogTitle>
    <DialogContent sx={{ p: 2 }}>
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <DatePicker
          views={["year", "month"]}
          label="Choose Month"
          minDate={new Date('2000-01-01')}
          maxDate={new Date('2100-12-31')}
          value={month}
          onChange={(newDate) => {
            // Empty or half typed: keep the month that is shown
            if (isMonth(newDate)) onChange(newDate);
          }}
          slotProps={{ textField: { fullWidth: true, sx: { mt: 1.5 } } }}
        />
      </LocalizationProvider>

      {/* Navigation buttons - simple layout */}
      <Box sx={{ mt: 2, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1 }}>
        <Button
          variant="outlined"
          onClick={() => {
            // addMonths, because from the 31st setMonth skips the shorter months
            onChange(addMonths(startOfMonth(month), -1));
          }}
          sx={{
            minWidth: 48,
            height: 44,
            fontSize: '1.125rem'
          }}
        >
          ←
        </Button>
        <Typography variant="h6" component="span" sx={{ minWidth: 136, textAlign: 'center' }}>
          {format(month, 'MMM - yyyy')}
        </Typography>
        <Button
          variant="outlined"
          onClick={() => {
            onChange(addMonths(startOfMonth(month), 1));
          }}
          sx={{
            minWidth: 48,
            height: 44,
            fontSize: '1.125rem'
          }}
        >
          →
        </Button>
      </Box>
    </DialogContent>
    <DialogActions sx={{ p: 2, justifyContent: 'space-between' }}>
      <Button 
        onClick={cancel}
        color="inherit"
        sx={{ px: 2 }}
      >
        Cancel
      </Button>
      <Button 
        onClick={onClose} 
        variant="contained"
        sx={{ px: 3 }}
      >
        Apply
      </Button>
    </DialogActions>
  </Dialog>;
};

export default MonthDialog;
