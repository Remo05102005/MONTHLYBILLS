import React, { useRef } from 'react';
import { Box, InputBase, Typography } from '@mui/material';
import { DISPLAY } from '../../khata';
import { formatAmountDisplay } from '../../core/expenseEntry';

/** A plain field: the number pad opens only when it is tapped. */
const AmountField = ({ amount, focused, isIncome, error, accent, fieldBg, onChange, onFocusChange }) => {
  const amountRef = useRef(null);
  const shownAmount = focused ? amount : formatAmountDisplay(amount);
  // Only real digits switch the field to the big-number layout. While it is empty (even when
  // focused) it stays full width so the whole "Enter amount" prompt is readable.
  const amountHasText = shownAmount.length > 0;

  return (
    <Box>
      <Box
        data-keep-keyboard
        onClick={() => amountRef.current && amountRef.current.focus()}
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'center',
          gap: 0.5,
          px: 2,
          py: 1.75,
          borderRadius: '10px',
          bgcolor: focused ? 'background.paper' : fieldBg,
          border: '2px solid',
          borderColor: error ? 'error.main' : (focused ? accent : 'transparent'),
          cursor: 'text',
          boxShadow: 'inset 0 0 0 1px rgba(168, 102, 11, 0.35), inset 0 0 0 4px #FFFDFA, inset 0 0 0 5px rgba(168, 102, 11, 0.35)', // a double gold line, like the box for the sum
          transition: 'border-color 0.15s ease, background-color 0.15s ease',
        }}
      >
        <Typography
          component="span"
          sx={{ fontSize: '1.5rem', fontWeight: 500, opacity: 0.7, color: amountHasText ? 'text.primary' : 'text.secondary' }}
        >
          ₹
        </Typography>
        <InputBase
          inputRef={amountRef}
          value={shownAmount}
          onChange={onChange}
          onFocus={() => onFocusChange(true)}
          onBlur={() => onFocusChange(false)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
          placeholder="Enter amount"
          inputProps={{
            inputMode: 'decimal',
            enterKeyHint: 'done',
            autoComplete: 'off',
            'aria-label': 'Amount',
          }}
          sx={{
            // With a value the field is exactly as wide as its digits; without one it
            // stretches so the whole "Enter amount" prompt is readable.
            flex: amountHasText ? '0 1 auto' : 1,
            minWidth: 0,
            maxWidth: '100%',
            '& input': {
              p: 0,
              height: 'auto',
              textAlign: 'center',
              fontVariantNumeric: 'tabular-nums',
              lineHeight: amountHasText ? 1.2 : 1.9,
              fontSize: amountHasText ? '3rem' : '1.4rem',
              fontWeight: amountHasText ? 400 : 500,
              fontFamily: amountHasText ? DISPLAY : 'inherit',
              width: amountHasText ? `${Math.max(shownAmount.length, 1) + 0.6}ch` : '100%',
              minWidth: amountHasText ? '1.5ch' : 0,
              color: isIncome && amount ? 'success.main' : 'text.primary',
            },
          }}
        />
      </Box>
      {error && (
        <Typography variant="body2" sx={{ mt: 1, textAlign: 'center', fontWeight: 500, color: 'error.main' }}>
          {error}
        </Typography>
      )}
    </Box>
  );
};

export default AmountField;
