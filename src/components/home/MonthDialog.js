import React from 'react';
import { Box, Typography, Button, TextField, Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import { format, startOfMonth, addMonths } from 'date-fns';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';

const isMonth = (date) => !!date && !isNaN(date);

/** Picks the month that Home shows. */
const MonthDialog = ({ open, month, onChange, onClose }) => (
  <Dialog 
    open={open} 
    onClose={onClose} 
    maxWidth="xs" 
    fullWidth
    PaperProps={{
      sx: {
        borderRadius: 2,
        boxShadow: 3
      }
    }}
  >
    <DialogTitle sx={{ textAlign: 'center', fontWeight: 'bold', fontSize: '1.1rem', pb: 1 }}>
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
          renderInput={(params) => (
            <TextField
              {...params}
              fullWidth
              sx={{ 
                mt: 1,
                '& .MuiOutlinedInput-root': {
                  borderRadius: 1,
                  '&:hover': {
                    backgroundColor: 'grey.50',
                  },
                  '&.Mui-focused': {
                    backgroundColor: 'grey.50',
                  }
                }
              }}
            />
          )}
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
            minWidth: 40,
            px: 1,
            py: 0.5,
            fontSize: '1rem'
          }}
        >
          ←
        </Button>
        <Typography variant="body1" sx={{ fontWeight: 'bold', minWidth: 120, textAlign: 'center' }}>
          {format(month, 'MMM - yyyy')}
        </Typography>
        <Button
          variant="outlined"
          onClick={() => {
            onChange(addMonths(startOfMonth(month), 1));
          }}
          sx={{
            minWidth: 40,
            px: 1,
            py: 0.5,
            fontSize: '1rem'
          }}
        >
          →
        </Button>
      </Box>
    </DialogContent>
    <DialogActions sx={{ p: 2, justifyContent: 'space-between' }}>
      <Button 
        onClick={onClose} 
        color="inherit"
        variant="outlined"
        sx={{
          borderRadius: 1,
          px: 2,
          py: 0.75,
          fontWeight: 'bold'
        }}
      >
        Cancel
      </Button>
      <Button 
        onClick={onClose} 
        variant="contained"
        sx={{
          borderRadius: 1,
          px: 2,
          py: 0.75,
          fontWeight: 'bold',
          backgroundColor: 'primary.main',
          color: 'white'
        }}
      >
        Apply
      </Button>
    </DialogActions>
  </Dialog>
);

export default MonthDialog;
