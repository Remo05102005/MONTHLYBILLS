import React from 'react';
import { Box, Dialog, Slide, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useAuth } from '../contexts/AuthContext';
import AmountField from './addExpense/AmountField';
import CategoryCard from './addExpense/CategoryCard';
import DateRow from './addExpense/DateRow';
import DeleteSubcategoryDialog from './addExpense/DeleteSubcategoryDialog';
import DiscardQuestion from './addExpense/DiscardQuestion';
import FormHeader from './addExpense/FormHeader';
import NoteRow from './addExpense/NoteRow';
import NoteText from './addExpense/NoteText';
import SaveBar from './addExpense/SaveBar';
import { closeKeyboardOnTap } from './addExpense/touch';
import useExpenseForm from './addExpense/useExpenseForm';
import useVisibleHeight from './addExpense/useVisibleHeight';

// The sheet drops in from the top edge.
const SlideDown = React.forwardRef(function SlideDown(props, ref) {
  return <Slide direction="down" ref={ref} {...props} />;
});

/** The add and edit form. What it remembers and does is in addExpense/useExpenseForm.js. */
const AddTransactionModal = ({ open, onClose, onSave, initialData, selectedMonth, onCustomSubcategoryAdded }) => {
  const theme = useTheme();
  const { currentUser } = useAuth();
  const { height: visibleHeight, top: viewportTop } = useVisibleHeight(open);
  const form = useExpenseForm({ open, onClose, onSave, initialData, selectedMonth, onCustomSubcategoryAdded, currentUser });
  const { isIncome, isNote, setTouched } = form;

  const accent = isIncome ? theme.palette.success.main : isNote ? theme.palette.warning.main : theme.palette.primary.main;
  const onAccent = theme.palette.getContrastText(accent);
  const fieldBg = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.08 : 0.05);

  return (
    <Dialog
      open={open}
      onClose={form.requestClose}
      TransitionComponent={SlideDown}
      maxWidth="xs"
      fullWidth
      BackdropProps={{ sx: { backgroundColor: 'rgba(8, 14, 22, 0.5)', backdropFilter: 'blur(2px)' } }}
      sx={{ '& .MuiDialog-container': { alignItems: 'flex-start' } }}
      PaperProps={{
        onClick: closeKeyboardOnTap,
        sx: {
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          m: 0,
          // MUI caps a dialog at 100% - 64px by default; the sheet sizes itself below.
          maxHeight: 'none',
          mt: `calc(env(safe-area-inset-top, 0px) + 8px + ${viewportTop}px)`,
          width: 'calc(100% - 16px)',
          maxWidth: 480,
          borderRadius: '28px',
          boxShadow: '0 22px 48px rgba(0, 0, 0, 0.32)',
          // A tall sheet: fills the screen below the status bar, and shrinks to the part
          // the keyboard leaves free so Save always stays visible above it.
          height: `min(780px, calc(${visibleHeight}px - env(safe-area-inset-top, 0px) - 20px))`,
        },
      }}
    >
      <FormHeader
        transactionType={form.transactionType}
        types={form.types}
        fieldBg={fieldBg}
        onTypeChange={form.handleTypeChange}
        onClose={form.requestClose}
      />

      {form.confirmDiscard && <DiscardQuestion onKeep={() => form.setConfirmDiscard(false)} onDiscard={onClose} />}

      {/* Scrolling middle */}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          px: 2,
          pt: 1.5,
          pb: 1.5,
          display: 'flex',
          flexDirection: 'column',
          gap: 2.5,
          scrollbarWidth: 'none',
          '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {isNote && (
          <NoteText value={form.description} error={form.errors.note} accent={accent} fieldBg={fieldBg} onChange={form.handleDescriptionChange} />
        )}
        {!isNote && <AmountField
          amount={form.amount}
          focused={form.amountFocused}
          isIncome={isIncome}
          error={form.errors.amount}
          accent={accent}
          fieldBg={fieldBg}
          onChange={form.handleAmountChange}
          onFocusChange={form.setAmountFocused}
        />}
        {!isNote && <CategoryCard form={form} accent={accent} onAccent={onAccent} />}
        <DateRow
          date={form.date}
          open={form.dateOpen}
          accent={accent}
          onOpenChange={form.setDateOpen}
          onChange={(date) => { form.setDate(date); setTouched(true); }}
        />
        {!isNote && <NoteRow value={form.description} accent={accent} onChange={form.handleDescriptionChange} />}
      </Box>

      <SaveBar
        amount={isNote ? '' : form.amount}
        saving={form.saving}
        isEdit={!!initialData?.id}
        accent={accent}
        onAccent={onAccent}
        onSave={form.handleSave}
      />

      <DeleteSubcategoryDialog
        open={form.deleteConfirmOpen}
        name={form.subcategoryToDelete}
        onCancel={form.handleCancelDelete}
        onDelete={form.handleConfirmDelete}
      />
    </Dialog>
  );
};

export default AddTransactionModal;
