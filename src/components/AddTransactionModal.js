import React, { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  ButtonBase,
  InputBase,
  TextField,
  Box,
  Typography,
  Collapse,
  IconButton,
  Slide,
  SvgIcon,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { MobileDatePicker } from '@mui/x-date-pickers/MobileDatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { format, isSameDay } from 'date-fns';
import {
  Close as CloseIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
  CalendarTodayOutlined as CalendarIcon,
  Notes as NotesIcon,
} from '@mui/icons-material';
import { removeUndefined } from '../utils/cleanObject';
import { useAuth } from '../contexts/AuthContext';
import { saveCustomSubcategory, getCustomSubcategories, checkSubcategoryExists, deleteCustomSubcategory } from '../firebase/customSubcategories';

const expenseCategories = {
  Milk: [],
  Vegetables: [],
  Fruits: [],
  Groceries: [],
  Chicken: [],
  Eggs: [],
  Petrol: ['Bike', 'Scooty', 'Car'],
  Bills: [
    'Phone Bill',
    'Electricity',
    'Toll Gate',
    'Rent',
    'Gas',
    'Cable',
    'Wife',
    'Children',
    'Medical',
    'Fees',
  ],
  Others: [],
};

const incomeCategories = ['Salary', 'Others'];

// One hue per category, used to tint its round icon badge.
const categoryHue = {
  Milk: 205,
  Vegetables: 140,
  Fruits: 355,
  Groceries: 30,
  Chicken: 20,
  Eggs: 45,
  Petrol: 265,
  Bills: 190,
  Others: 230,
  Salary: 150,
};

// Line icons (24px grid, drawn with a stroke) so every phone renders them the same.
const categoryIcons = {
  Milk: (
    <>
      <path d="M8 3h8l1 4v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V7z" />
      <path d="M7 7h10" />
      <path d="M10 13h4" />
    </>
  ),
  Vegetables: (
    <>
      <path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14z" />
      <path d="M5 19l9-9" />
    </>
  ),
  Fruits: (
    <>
      <path d="M12 8c-3-2-7 0-7 5 0 4 3 8 5 8 1 0 1.2-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-5-4-7-7-5z" />
      <path d="M12 8c0-2 1-4 3-5" />
    </>
  ),
  Groceries: (
    <>
      <path d="M3 10h18l-2 10H5z" />
      <path d="M8 10l3-6M16 10l-3-6" />
    </>
  ),
  Chicken: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="M13 13l6 6" />
      <path d="M17 21l4-4" />
    </>
  ),
  Eggs: <path d="M12 3c4 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3-11 7-11z" />,
  Petrol: (
    <>
      <rect x="5" y="3" width="9" height="18" rx="1.5" />
      <path d="M5 10h9" />
      <path d="M14 8h2.5A1.5 1.5 0 0 1 18 9.5V16a1.5 1.5 0 0 0 3 0V9l-3-3" />
    </>
  ),
  Bills: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  Others: (
    <>
      <circle cx="6" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18" cy="12" r="1.4" />
    </>
  ),
  Salary: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5h6v2" />
      <path d="M3 13h18" />
    </>
  ),
};

const CategoryBadge = ({ name, size = 42 }) => {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const hue = categoryHue[name] != null ? categoryHue[name] : 230;
  return (
    <Box
      sx={{
        width: size,
        height: size,
        flex: 'none',
        borderRadius: '50%',
        display: 'grid',
        placeItems: 'center',
        bgcolor: `hsl(${hue} ${dark ? 35 : 75}% ${dark ? 24 : 93}%)`,
        color: `hsl(${hue} ${dark ? 70 : 60}% ${dark ? 72 : 38}%)`,
      }}
    >
      <SvgIcon
        viewBox="0 0 24 24"
        sx={{
          fontSize: size * 0.52,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }}
      >
        {categoryIcons[name]}
      </SvgIcon>
    </Box>
  );
};

// One line of text that scrolls sideways when it is too long, instead of being cut off with "…".
const ScrollText = ({ children, sx, ...rest }) => (
  <Typography
    component="span"
    {...rest}
    sx={{
      display: 'block',
      minWidth: 0,
      maxWidth: '100%',
      overflowX: 'auto',
      whiteSpace: 'nowrap',
      touchAction: 'pan-x',
      scrollbarWidth: 'none',
      '&::-webkit-scrollbar': { display: 'none' },
      ...sx,
    }}
  >
    {children}
  </Typography>
);

// The sheet drops in from the top edge.
const SlideDown = React.forwardRef(function SlideDown(props, ref) {
  return <Slide direction="down" ref={ref} {...props} />;
});

// Default date for a brand-new transaction: if the user is currently browsing
// a past/future month, default into that month (clamped to a valid day) instead
// of always defaulting to today — otherwise a transaction added while viewing
// an old month silently lands in the current month's bucket.
const getDefaultDateForMonth = (selectedMonth) => {
  const today = new Date();
  if (
    !selectedMonth ||
    (selectedMonth.getFullYear() === today.getFullYear() && selectedMonth.getMonth() === today.getMonth())
  ) {
    return today;
  }
  const lastDayOfSelectedMonth = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0).getDate();
  const day = Math.min(today.getDate(), lastDayOfSelectedMonth);
  return new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), day);
};

// Custom subcategories can come back from Firebase in a couple of shapes
// (a plain string, { name: ... }, or a legacy { subcategoryName: true } map) —
// normalize to the display name used for chip labels/matching.
const getSubcategoryDisplayName = (subCat) => {
  if (typeof subCat === 'string') {
    return subCat;
  }
  if (typeof subCat === 'object' && subCat !== null) {
    if (subCat.name) {
      return subCat.name;
    }
    return Object.keys(subCat)[0] || String(subCat);
  }
  return String(subCat);
};

// "12500.5" -> "12,500.5" (Indian grouping), keeping a trailing "." / "0" while typing.
const formatAmountDisplay = (raw) => {
  if (!raw) return '';
  const [intPart, decPart] = raw.split('.');
  const grouped = Number(intPart || '0').toLocaleString('en-IN');
  return decPart !== undefined ? `${grouped}.${decPart}` : grouped;
};

const haptic = (ms = 8) => {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {
    // Haptics are a nicety only.
  }
};

// Height of the area not covered by the on-screen keyboard. Android Chrome keeps the
// layout viewport the same height when the keyboard opens, so the sheet must size
// itself from the visual viewport to stay fully visible above the keyboard.
const useVisibleHeight = (active) => {
  const [height, setHeight] = useState(() => window.innerHeight);
  // If Chrome still pans the visible area up (offsetTop > 0), the sheet follows it.
  const [top, setTop] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const vv = window.visualViewport;

    // Ask Chrome to shrink the page for the keyboard instead of panning it upward, which is
    // what made the sheet jump up and settle back down. Only while the sheet is open, so the
    // rest of the app keeps its normal keyboard behaviour.
    const meta = document.querySelector('meta[name="viewport"]');
    const originalContent = meta ? meta.getAttribute('content') : null;
    if (meta && originalContent && originalContent.indexOf('interactive-widget') === -1) {
      meta.setAttribute('content', originalContent + ', interactive-widget=resizes-content');
    }

    let frame = null;
    const read = () => {
      setHeight(vv ? vv.height : window.innerHeight);
      setTop(vv ? vv.offsetTop : 0);
    };
    // One update per frame, so a burst of resize/scroll events never causes a wobble.
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    read();
    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      if (vv) {
        vv.removeEventListener('resize', update);
        vv.removeEventListener('scroll', update);
      }
      window.removeEventListener('resize', update);
      if (meta && originalContent !== null) meta.setAttribute('content', originalContent);
    };
  }, [active]);
  return { height, top };
};

const AddTransactionModal = ({ open, onClose, onSave, initialData, selectedMonth, onCustomSubcategoryAdded }) => {
  const theme = useTheme();
  const { currentUser } = useAuth();
  const { height: visibleHeight, top: viewportTop } = useVisibleHeight(open);
  const [transactionType, setTransactionType] = useState('expense');
  const [category, setCategory] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [amountFocused, setAmountFocused] = useState(false);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date());
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [customSubcategoryInput, setCustomSubcategoryInput] = useState('');
  const [showCustomSubcategoryInput, setShowCustomSubcategoryInput] = useState(false);
  const [isSavingCustomSubcategory, setIsSavingCustomSubcategory] = useState(false);
  const [customSubcategoryError, setCustomSubcategoryError] = useState('');
  const [showOtherTextBox, setShowOtherTextBox] = useState(false);
  const [otherTapped, setOtherTapped] = useState(false);
  const [otherTextValue, setOtherTextValue] = useState('');
  const [customSubcategories, setCustomSubcategories] = useState([]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [subcategoryToDelete, setSubcategoryToDelete] = useState(null);
  // The category card: 'categories' (all tiles) -> 'subcategories' (inside the card) -> 'summary'.
  const [pickerStep, setPickerStep] = useState('categories');

  const amountRef = useRef(null);
  const noteRef = useRef(null);
  const swipeStartY = useRef(null);
  const longPressTimer = useRef(null);
  const longPressFired = useRef(false);

  // For an "Others" transaction whose subcategory was saved as one-time free text
  // (never persisted as a reusable custom subcategory), the raw text doesn't match
  // the "Other" chip or any custom-subcategory chip, so nothing appears selected
  // when reopening it for edit. This holds that raw text until the custom
  // subcategory list has loaded and we can tell whether it's free text or a
  // known custom subcategory (see the resolution effect below).
  const pendingRawSubCategoryRef = useRef(null);
  // Bumped every time the modal opens, so the custom-subcategory fetch effect
  // below re-runs (and re-resolves pendingRawSubCategoryRef) even when the
  // category is unchanged from the last time it was open — e.g. editing two
  // different "Others" transactions back-to-back wouldn't otherwise trigger
  // that effect a second time.
  const [openSessionId, setOpenSessionId] = useState(0);

  useEffect(() => {
    if (open) {
      setOpenSessionId(id => id + 1);
      // These "Others"/custom-subcategory helper fields are local to a single
      // in-progress edit and must not leak into the next time the modal opens
      // (it stays mounted for the lifetime of the page — only `open` toggles).
      setShowOtherTextBox(false);
      setOtherTapped(false);
      setOtherTextValue('');
      setShowCustomSubcategoryInput(false);
      setCustomSubcategoryInput('');
      setCustomSubcategoryError('');
      setDeleteConfirmOpen(false);
      setSubcategoryToDelete(null);
      setDateOpen(false);
      setAmountFocused(false);
      setConfirmDiscard(false);
      setTouched(false);

      if (initialData) {
        setTransactionType(initialData.type || 'expense');
        setCategory(initialData.category || '');
        setSubCategory(initialData.subCategory || '');
        setAmount(initialData.amount != null ? String(initialData.amount) : '');
        setDescription(initialData.description || '');
        setDate(initialData.date ? new Date(initialData.date) : new Date());
        setErrors({});
        setPickerStep(initialData.category ? 'summary' : 'categories');
        // Others' subcategory might be a one-time free-text value rather than a
        // known custom subcategory — resolved once the fetch below tells us which.
        pendingRawSubCategoryRef.current =
          initialData.category === 'Others' && initialData.subCategory
            ? initialData.subCategory
            : null;
      } else {
        setTransactionType('expense');
        setCategory('');
        setSubCategory('');
        setAmount('');
        setDescription('');
        setDate(getDefaultDateForMonth(selectedMonth));
        setErrors({});
        setPickerStep('categories');
        pendingRawSubCategoryRef.current = null;
      }
    }
  }, [open, initialData, selectedMonth]);

  // Fetch custom subcategories when category changes
  useEffect(() => {
    let cancelled = false;
    const fetchCustomSubcategories = async () => {
      if (category && currentUser) {
        try {
          const subcats = await getCustomSubcategories(currentUser.uid, category);
          if (!cancelled) {
            setCustomSubcategories(subcats || []);
            resolvePendingRawSubCategory(subcats || []);
          }
        } catch (error) {
          console.error('Error fetching custom subcategories:', error);
          if (!cancelled) {
            setCustomSubcategories([]);
            resolvePendingRawSubCategory([]);
          }
        }
      } else {
        setCustomSubcategories([]);
      }
    };

    // If the subcategory being edited turns out not to be one of the fetched
    // custom subcategories, it must be a one-time free-text "Other" value —
    // switch the UI into the "Other" chip + text box so it's visible/editable
    // instead of appearing blank because nothing matches it.
    const resolvePendingRawSubCategory = (subcats) => {
      const raw = pendingRawSubCategoryRef.current;
      if (!raw || category !== 'Others') return;
      pendingRawSubCategoryRef.current = null;
      if (raw === 'Other') return;
      const isKnownCustomSubcategory = subcats.some(sc => getSubcategoryDisplayName(sc) === raw);
      if (!isKnownCustomSubcategory) {
        setSubCategory('Other');
        setShowOtherTextBox(true);
        setOtherTextValue(raw);
      }
    };

    fetchCustomSubcategories();
    // Ignore a stale response if the user switches categories again before it resolves.
    return () => { cancelled = true; };
  }, [category, currentUser, openSessionId]);

  // A category with subcategories you added (e.g. Milk) only learns that after they load, so open
  // the list then. Never fires once a subcategory is picked.
  useEffect(() => {
    if (pickerStep === 'summary' && category && !subCategory && customSubcategories.length > 0) {
      setPickerStep('subcategories');
    }
  }, [pickerStep, category, subCategory, customSubcategories]);

  // ---- Validation / save --------------------------------------------------

  const validateForm = () => {
    const newErrors = {};

    if (!category) {
      newErrors.category = 'Pick a category';
    }

    // Check if category has subcategories and subcategory is required
    const hasPredefinedSubcategories = expenseCategories[category] && expenseCategories[category].length > 0;
    const hasCustomSubcategories = customSubcategories && customSubcategories.length > 0;

    // For Others category, always require a subcategory (either custom or "Other" with text)
    if (category === 'Others') {
      if (!subCategory) {
        newErrors.subCategory = 'Pick a subcategory';
      } else if (subCategory === 'Other' && !otherTextValue.trim()) {
        newErrors.subCategory = 'Say what it was for';
      }
    } else if ((hasPredefinedSubcategories || hasCustomSubcategories) && !subCategory) {
      newErrors.subCategory = 'Pick a subcategory';
    }

    if (!amount) {
      newErrors.amount = 'Enter an amount';
    } else if (isNaN(amount) || parseFloat(amount) < 0) {
      newErrors.amount = 'Enter a valid amount';
    }

    setErrors(newErrors);
    if (newErrors.category) setPickerStep('categories');
    else if (newErrors.subCategory) setPickerStep('subcategories');
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (!validateForm()) {
      return;
    }

    let finalSubCategory = subCategory;

    // Logic for Others category: create custom subcategory if needed
    if (category === 'Others') {
      // If "Other" is selected and there's text in the text box, use that as the subcategory.
      // This is a one-time value — it is NOT saved to Firebase as a reusable custom subcategory.
      if (subCategory === 'Other' && otherTextValue.trim()) {
        finalSubCategory = otherTextValue.trim();
      }
      // If a custom subcategory is already selected, use it as is
      else if (subCategory && subCategory !== 'Other') {
        finalSubCategory = subCategory;
      }
      // If no subcategory is selected, set to undefined
      else {
        finalSubCategory = undefined;
      }
    }

    const transaction = removeUndefined({
      id: initialData && initialData.id ? initialData.id : undefined,
      type: transactionType,
      category: category,
      subCategory: category === 'Others' ? finalSubCategory : (subCategory || undefined),
      amount: parseFloat(amount),
      description: description || undefined,
      date: date.toISOString(),
    });

    onSave(transaction);
    onClose();
  };

  // ---- Closing ------------------------------------------------------------

  const hasEntry = initialData ? true : !!(amount || category || description || otherTextValue);
  const isDirty = touched && hasEntry;

  const requestClose = () => {
    if (isDirty) {
      blurActive();
      setConfirmDiscard(true);
    } else {
      onClose();
    }
  };

  // Swipe up on the header to dismiss, like pushing the island back up.
  const handleSwipeStart = (e) => {
    swipeStartY.current = e.touches[0].clientY;
  };
  const handleSwipeEnd = (e) => {
    if (swipeStartY.current == null) return;
    const dy = e.changedTouches[0].clientY - swipeStartY.current;
    swipeStartY.current = null;
    if (dy < -50) requestClose();
  };

  // ---- Field handlers -----------------------------------------------------

  const blurActive = () => {
    const el = document.activeElement;
    if (el && el !== document.body && el.blur) el.blur();
  };

  const handleTypeChange = (newType) => {
    if (newType === transactionType) return;
    blurActive();
    setTouched(true);
    setTransactionType(newType);
    setCategory('');
    setSubCategory('');
    setErrors({});
    setPickerStep('categories');
    setShowOtherTextBox(false);
    setOtherTextValue('');
    setShowCustomSubcategoryInput(false);
  };

  const handleAmountChange = (event) => {
    let value = event.target.value.replace(',', '.');
    if (value.startsWith('.')) value = `0${value}`;
    if (value === '' || /^\d{0,9}(\.\d{0,2})?$/.test(value)) {
      setAmount(value);
      setTouched(true);
      setErrors(prev => (prev.amount ? { ...prev, amount: '' } : prev));
    }
  };

  const handleCategorySelect = (cat) => {
    // Picking a category closes the keyboard so the whole sheet is visible again.
    haptic();
    blurActive();
    setTouched(true);
    if (cat !== category) {
      setCategory(cat);
      setSubCategory('');
      // Drop the previous category's own subcategories right away so they never flash.
      setCustomSubcategories([]);
      setShowOtherTextBox(false);
      setOtherTextValue('');
      setShowCustomSubcategoryInput(false);
      setCustomSubcategoryInput('');
      setCustomSubcategoryError('');
    }
    setErrors(prev => ({ ...prev, category: '', subCategory: '' }));
    // Categories with subcategories open them inside the same card; the rest collapse straight to
    // the summary row. Subcategories you added load afterwards, and the effect above opens the list.
    const hasSubcategories =
      cat === 'Others' ||
      (expenseCategories[cat] && expenseCategories[cat].length > 0) ||
      (cat === category && customSubcategories.length > 0);
    setPickerStep(hasSubcategories ? 'subcategories' : 'summary');
  };

  const handleSubcategorySelect = (name) => {
    haptic();
    blurActive();
    setTouched(true);
    setSubCategory(name);
    setPickerStep('summary');
    setErrors(prev => ({ ...prev, subCategory: '' }));
    setShowCustomSubcategoryInput(false);
    if (showOtherTextBox) {
      setShowOtherTextBox(false);
      setOtherTextValue('');
    }
  };

  const handleOtherSelect = () => {
    setTouched(true);
    setSubCategory('Other');
    setShowOtherTextBox(true);
    setOtherTapped(true);
    setShowCustomSubcategoryInput(false);
    setOtherTextValue('');
    setErrors(prev => ({ ...prev, subCategory: '' }));
  };

  const handleSaveCustomSubcategory = async () => {
    const name = customSubcategoryInput.trim();
    if (!name) {
      setCustomSubcategoryError('Enter a name');
      return;
    }
    if (!currentUser) {
      setCustomSubcategoryError('Please sign in to add custom subcategories');
      return;
    }

    try {
      setIsSavingCustomSubcategory(true);
      const exists = await checkSubcategoryExists(currentUser.uid, category, name);
      if (exists) {
        setCustomSubcategoryError('This subcategory already exists');
        return;
      }

      await saveCustomSubcategory(currentUser.uid, category, name);
      // Add the new subcategory to the state immediately
      setCustomSubcategories(prev => [...prev, { name, createdAt: new Date().toISOString() }]);
      setSubCategory(name);
      setPickerStep('summary');
      setTouched(true);
      setErrors(prev => ({ ...prev, subCategory: '' }));
      setCustomSubcategoryInput('');
      setShowCustomSubcategoryInput(false);
      setCustomSubcategoryError('');
      blurActive();

      // Notify parent component that a custom subcategory was added
      if (onCustomSubcategoryAdded) {
        onCustomSubcategoryAdded();
      }
    } catch (error) {
      console.error('Error saving custom subcategory:', error);
      setCustomSubcategoryError('Failed to save. Please try again.');
    } finally {
      setIsSavingCustomSubcategory(false);
    }
  };

  // Open delete confirmation dialog
  const openDeleteConfirm = (subcategoryName) => {
    setSubcategoryToDelete(subcategoryName);
    setDeleteConfirmOpen(true);
  };

  // Press and hold a subcategory you added to delete it (right-click does the same on desktop).
  const startLongPress = (name) => {
    longPressFired.current = false;
    clearTimeout(longPressTimer.current);
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      haptic(15);
      openDeleteConfirm(name);
    }, 500);
  };
  const cancelLongPress = () => clearTimeout(longPressTimer.current);
  useEffect(() => () => clearTimeout(longPressTimer.current), []);

  const cancelNewSubcategory = () => {
    setShowCustomSubcategoryInput(false);
    setCustomSubcategoryInput('');
    setCustomSubcategoryError('');
    blurActive();
    // Nothing to choose from (e.g. Milk), so cancelling goes back to the summary row.
    if (allSubcategories.length === 0) setPickerStep('summary');
  };

  // Handle confirmed delete
  const handleConfirmDelete = async () => {
    if (!currentUser || !category || !subcategoryToDelete) return;

    try {
      await deleteCustomSubcategory(currentUser.uid, category, subcategoryToDelete);
      // Remove from local state
      setCustomSubcategories(prev => prev.filter(subcat => getSubcategoryDisplayName(subcat) !== subcategoryToDelete));
      // Clear selection if deleted subcategory was selected
      if (subCategory === subcategoryToDelete) {
        setSubCategory('');
      }
      setDeleteConfirmOpen(false);
      setSubcategoryToDelete(null);
    } catch (error) {
      console.error('Error deleting subcategory:', error);
      setDeleteConfirmOpen(false);
    }
  };

  // Cancel delete
  const handleCancelDelete = () => {
    setDeleteConfirmOpen(false);
    setSubcategoryToDelete(null);
  };

  // ---- Derived values -----------------------------------------------------

  const isIncome = transactionType === 'income';
  const accent = isIncome ? theme.palette.success.main : theme.palette.primary.main;
  const onAccent = theme.palette.getContrastText(accent);
  const fieldBg = alpha(theme.palette.text.primary, theme.palette.mode === 'dark' ? 0.08 : 0.05);
  const categories = isIncome ? incomeCategories : Object.keys(expenseCategories);
  const predefinedSubcategories = expenseCategories[category] || [];
  const customNames = customSubcategories.map(getSubcategoryDisplayName);
  const allSubcategories = [...(category === 'Others' ? ['Other'] : []), ...predefinedSubcategories, ...customNames];

  const today = new Date();
  const isToday = isSameDay(date, today);

  const shownAmount = amountFocused ? amount : formatAmountDisplay(amount);
  // Only real digits switch the field to the big-number layout. While it is empty (even when
  // focused) it stays full width so the whole "Enter amount" prompt is readable.
  const amountHasText = shownAmount.length > 0;
  const summarySub = subCategory === 'Other'
    ? (otherTextValue.trim() || 'Other')
    : subCategory;

  // Tapping anywhere that is not a text field closes the keyboard (runs after the tapped
  // control's own handler, so layout changes cannot swallow that tap).
  const handleSheetClick = (e) => {
    const active = document.activeElement;
    if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA')) return;
    if (e.target.closest && e.target.closest('input, textarea, .MuiInputBase-root, [data-keep-keyboard]')) return;
    active.blur();
  };

  const textFieldSx = {
    '& .MuiOutlinedInput-root': { borderRadius: '14px' },
  };

  const sectionLabelSx = (hasError) => ({
    fontSize: '0.72rem',
    fontWeight: 700,
    letterSpacing: '0.07em',
    textTransform: 'uppercase',
    color: hasError ? 'error.main' : 'text.secondary',
  });

  const rowButtonSx = {
    width: '100%',
    justifyContent: 'space-between',
    gap: 1.5,
    px: 1.75,
    py: 1.5,
    borderRadius: '16px',
    border: '1.5px solid',
    borderColor: 'divider',
    textAlign: 'left',
  };

  const subOptionSx = (selected) => ({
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

  // The picked category as one row at the top of the card. "Change" brings the 9 tiles back.
  const selectionRow = category ? (
    <ButtonBase
      onClick={() => setPickerStep('categories')}
      aria-label="Change category"
      sx={{ width: '100%', justifyContent: 'flex-start', gap: 1.5, textAlign: 'left', borderRadius: '14px' }}
    >
      <CategoryBadge name={category} size={42} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <ScrollText sx={{ fontWeight: 700, lineHeight: 1.25 }}>{category}</ScrollText>
        {pickerStep === 'subcategories' ? (
          <Typography
            variant="body2"
            sx={{ lineHeight: 1.3, color: errors.subCategory ? 'error.main' : 'text.secondary', fontWeight: errors.subCategory ? 600 : 400 }}
            noWrap
          >
            {errors.subCategory || (allSubcategories.length === 0 ? 'Add a subcategory (optional)' : 'Choose a subcategory')}
          </Typography>
        ) : (
          summarySub && (
            <ScrollText variant="body2" title={summarySub} sx={{ lineHeight: 1.3, color: 'text.secondary' }}>{summarySub}</ScrollText>
          )
        )}
      </Box>
      <Typography variant="body2" sx={{ fontWeight: 700, color: accent }}>Change</Typography>
    </ButtonBase>
  ) : null;

  return (
    <Dialog
      open={open}
      onClose={requestClose}
      TransitionComponent={SlideDown}
      maxWidth="xs"
      fullWidth
      BackdropProps={{ sx: { backgroundColor: 'rgba(8, 14, 22, 0.5)', backdropFilter: 'blur(2px)' } }}
      sx={{ '& .MuiDialog-container': { alignItems: 'flex-start' } }}
      PaperProps={{
        onClick: handleSheetClick,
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
      {/* Header: Expense / Income + close (swipe up here also closes) */}
      <Box
        onTouchStart={handleSwipeStart}
        onTouchEnd={handleSwipeEnd}
        sx={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 1.25, px: 2, pt: 2, pb: 0.5 }}
      >
        <Box
          role="tablist"
          sx={{ flex: 1, display: 'flex', p: '3px', borderRadius: '16px', bgcolor: fieldBg }}
        >
          {['expense', 'income'].map((type) => {
            const selected = transactionType === type;
            const typeColor = type === 'income' ? theme.palette.success.main : theme.palette.primary.main;
            return (
              <ButtonBase
                key={type}
                role="tab"
                aria-selected={selected}
                onClick={() => handleTypeChange(type)}
                sx={{
                  flex: 1,
                  py: 1.1,
                  borderRadius: '13px',
                  fontWeight: 700,
                  fontSize: '0.9375rem',
                  textTransform: 'capitalize',
                  color: selected ? theme.palette.getContrastText(typeColor) : 'text.secondary',
                  bgcolor: selected ? typeColor : 'transparent',
                  transition: 'background-color 0.2s ease, color 0.2s ease',
                }}
              >
                {type}
              </ButtonBase>
            );
          })}
        </Box>
        <IconButton
          onClick={requestClose}
          aria-label="Close"
          sx={{ width: 44, height: 44, bgcolor: fieldBg, color: 'text.secondary' }}
        >
          <CloseIcon />
        </IconButton>
      </Box>

      {confirmDiscard && (
        <Box
          sx={{
            flex: 'none',
            mx: 2,
            mt: 1.25,
            px: 1.5,
            py: 1.25,
            borderRadius: '14px',
            bgcolor: alpha(theme.palette.error.main, 0.12),
            display: 'flex',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Typography variant="body2" sx={{ flex: 1, fontWeight: 500 }}>
            Discard this entry?
          </Typography>
          <Button size="small" onClick={() => setConfirmDiscard(false)} sx={{ borderRadius: '10px', color: 'text.primary' }}>
            Keep editing
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            disableElevation
            onClick={onClose}
            sx={{ borderRadius: '10px' }}
          >
            Discard
          </Button>
        </Box>
      )}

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
        {/* Amount. A plain field: the number pad opens only when it is tapped. */}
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
              borderRadius: '22px',
              bgcolor: amountFocused ? 'background.paper' : fieldBg,
              border: '2px solid',
              borderColor: errors.amount ? 'error.main' : (amountFocused ? accent : 'transparent'),
              cursor: 'text',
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
              onChange={handleAmountChange}
              onFocus={() => setAmountFocused(true)}
              onBlur={() => setAmountFocused(false)}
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
                  fontWeight: amountHasText ? 800 : 500,
                  letterSpacing: amountHasText ? '-0.03em' : 0,
                  width: amountHasText ? `${Math.max(shownAmount.length, 1) + 0.6}ch` : '100%',
                  minWidth: amountHasText ? '1.5ch' : 0,
                  color: isIncome && amount ? 'success.main' : 'text.primary',
                },
              }}
            />
          </Box>
          {errors.amount && (
            <Typography variant="body2" sx={{ mt: 1, textAlign: 'center', fontWeight: 500, color: 'error.main' }}>
              {errors.amount}
            </Typography>
          )}
        </Box>

        {/* Category and subcategory live in ONE card. It starts as the 9 category tiles; once one is
            picked the tiles are replaced by that category, with its subcategories inside the same card. */}
        <Box
          sx={{
            p: 1.5,
            borderRadius: '22px',
            border: '1.5px solid',
            borderColor: errors.category || errors.subCategory ? 'error.main' : 'divider',
            bgcolor: 'background.paper',
            transition: 'border-color 0.15s ease',
          }}
        >
        <Box
          key={pickerStep}
          sx={{
            '@keyframes pickerIn': {
              from: { opacity: 0, transform: 'translateY(6px)' },
              to: { opacity: 1, transform: 'none' },
            },
            animation: 'pickerIn 0.18s ease',
          }}
        >
          {/* Step 1: all categories */}
          {pickerStep === 'categories' && (
            <>
              <Typography sx={{ ...sectionLabelSx(!!errors.category), mb: 1.25 }}>
                {errors.category || 'Category'}
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.25 }}>
                {categories.map((cat) => {
                  const selected = category === cat;
                  return (
                    <ButtonBase
                      key={cat}
                      aria-pressed={selected}
                      onClick={() => handleCategorySelect(cat)}
                      sx={{
                        flexDirection: 'column',
                        gap: 0.75,
                        px: 0.5,
                        py: 1.5,
                        borderRadius: '18px',
                        border: '1.5px solid',
                        borderColor: selected ? accent : 'divider',
                        bgcolor: selected ? alpha(accent, 0.12) : 'background.paper',
                        fontSize: '0.8125rem',
                        fontWeight: selected ? 700 : 500,
                        color: selected ? accent : 'text.primary',
                        transition: 'background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease',
                        WebkitTapHighlightColor: 'transparent',
                        '&:active': { transform: 'scale(0.96)' },
                      }}
                    >
                      <CategoryBadge name={cat} size={46} />
                      {cat}
                    </ButtonBase>
                  );
                })}
              </Box>
            </>
          )}

          {/* Step 2: the chosen category's subcategories */}
          {pickerStep === 'subcategories' && category && (
            <>
              {selectionRow}

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 1,
                  mt: 1.5,
                  pt: 1.5,
                  borderTop: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <ButtonBase
                  onClick={() => {
                    setShowCustomSubcategoryInput(v => !v);
                    setCustomSubcategoryError('');
                  }}
                  sx={{
                    ...subOptionSx(showCustomSubcategoryInput),
                    borderStyle: 'dashed',
                    borderColor: accent,
                    color: accent,
                    gap: 0.75,
                  }}
                >
                  <AddIcon sx={{ fontSize: '1.2rem' }} />
                  New
                </ButtonBase>
                {allSubcategories.map((name) => {
                  const isCustom = customNames.includes(name);
                  return (
                    <ButtonBase
                      key={name}
                      aria-pressed={subCategory === name}
                      onClick={() => {
                        // A long press already opened the delete prompt; do not also select.
                        if (longPressFired.current) {
                          longPressFired.current = false;
                          return;
                        }
                        if (name === 'Other' && category === 'Others') handleOtherSelect();
                        else handleSubcategorySelect(name);
                      }}
                      {...(isCustom
                        ? {
                          onPointerDown: () => startLongPress(name),
                          onPointerUp: cancelLongPress,
                          onPointerLeave: cancelLongPress,
                          onPointerCancel: cancelLongPress,
                          onContextMenu: (e) => { e.preventDefault(); openDeleteConfirm(name); },
                        }
                        // Built-in options never long-press, but they must clear a stale flag left
                        // by an earlier long press so their own tap is not swallowed.
                        : { onPointerDown: () => { longPressFired.current = false; } })}
                      sx={subOptionSx(subCategory === name)}
                    >
                      <ScrollText title={name} sx={{ font: 'inherit', color: 'inherit' }}>
                        {name}
                      </ScrollText>
                    </ButtonBase>
                  );
                })}
              </Box>

              {customNames.length > 0 && (
                <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
                  Press and hold a subcategory you added to delete it
                </Typography>
              )}

              {/* Free text for "Others › Other" */}
              {category === 'Others' && showOtherTextBox && (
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
                  sx={{ ...textFieldSx, mt: 1.5 }}
                />
              )}

              {/* Inline "new subcategory" card with Cancel and Add */}
              <Collapse in={showCustomSubcategoryInput} unmountOnExit>
                <Box
                  sx={{
                    mt: 1.5,
                    p: 1.5,
                    borderRadius: '16px',
                    border: '1.5px solid',
                    borderColor: alpha(accent, 0.5),
                    bgcolor: alpha(accent, 0.06),
                  }}
                >
                  <TextField
                    fullWidth
                    autoFocus
                    label="New subcategory"
                    value={customSubcategoryInput}
                    onChange={(e) => {
                      setCustomSubcategoryInput(e.target.value);
                      setCustomSubcategoryError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveCustomSubcategory();
                      } else if (e.key === 'Escape') {
                        e.stopPropagation();
                        cancelNewSubcategory();
                      }
                    }}
                    inputProps={{ enterKeyHint: 'done', autoCapitalize: 'words' }}
                    error={!!customSubcategoryError}
                    helperText={customSubcategoryError}
                    size="small"
                    disabled={isSavingCustomSubcategory}
                    sx={{ ...textFieldSx, '& .MuiOutlinedInput-root': { borderRadius: '12px', bgcolor: 'background.paper' } }}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1.25 }}>
                    <Button
                      onClick={cancelNewSubcategory}
                      disabled={isSavingCustomSubcategory}
                      sx={{ borderRadius: '12px', color: 'text.secondary', px: 2 }}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="contained"
                      disableElevation
                      onClick={handleSaveCustomSubcategory}
                      disabled={isSavingCustomSubcategory}
                      sx={{
                        borderRadius: '12px',
                        px: 2.5,
                        bgcolor: accent,
                        color: onAccent,
                        '&:hover': { bgcolor: accent, filter: 'brightness(0.92)' },
                      }}
                    >
                      {isSavingCustomSubcategory ? 'Adding…' : 'Add'}
                    </Button>
                  </Box>
                </Box>
              </Collapse>
            </>
          )}

          {/* Step 3: what was picked, collapsed to one row */}
          {pickerStep === 'summary' && category && (
            <>
              {selectionRow}
              {/* A category with no subcategories yet would otherwise offer no way to add one. */}
              {allSubcategories.length === 0 && (
                <ButtonBase
                  onClick={() => {
                    setPickerStep('subcategories');
                    setShowCustomSubcategoryInput(true);
                    setCustomSubcategoryError('');
                  }}
                  sx={{
                    ...subOptionSx(false),
                    width: '100%',
                    mt: 1.5,
                    gap: 0.75,
                    justifyContent: 'center',
                    borderStyle: 'dashed',
                    borderColor: accent,
                    color: accent,
                  }}
                >
                  <AddIcon sx={{ fontSize: '1.2rem' }} />
                  Add a subcategory
                </ButtonBase>
              )}
            </>
          )}
        </Box>
        </Box>

        {/* Date: defaults to today, opens the calendar */}
        <ButtonBase
          onClick={() => { blurActive(); setDateOpen(true); }}
          aria-label="Change date"
          sx={rowButtonSx}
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
            open={dateOpen}
            onClose={() => setDateOpen(false)}
            value={date}
            onChange={(d) => { if (d && !isNaN(d)) { setDate(d); setTouched(true); } }}
            slotProps={{ textField: { sx: { display: 'none' } } }}
          />
        </LocalizationProvider>

        {/* Note: a row that is the field itself. One tap types; nothing opens until it is tapped. */}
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
            value={description}
            onChange={(e) => { setDescription(e.target.value); setTouched(true); }}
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
      </Box>

      {/* Save stays pinned, so it sits right above the keyboard when one is open */}
      <Box sx={{ flex: 'none', px: 2, pt: 1.25, pb: 'max(16px, env(safe-area-inset-bottom, 0px))', borderTop: '1px solid', borderColor: 'divider' }}>
        <Button
          fullWidth
          variant="contained"
          disableElevation
          onClick={handleSave}
          sx={{
            height: 54,
            borderRadius: '18px',
            fontWeight: 800,
            fontSize: '1.0625rem',
            bgcolor: accent,
            color: onAccent,
            '&:hover': { bgcolor: accent, filter: 'brightness(0.92)' },
          }}
        >
          {initialData ? 'Update' : 'Save'}{amount ? ` · ₹${formatAmountDisplay(amount)}` : ''}
        </Button>
      </Box>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteConfirmOpen}
        onClose={handleCancelDelete}
        maxWidth="xs"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 2,
            margin: 2,
          },
        }}
      >
        <DialogTitle sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          pb: 1,
          color: 'error.main'
        }}>
          <DeleteIcon color="error" />
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            Delete Subcategory
          </Typography>
        </DialogTitle>
        <DialogContent>
          <Typography variant="body1" sx={{ mb: 1 }}>
            Are you sure you want to delete this subcategory?
          </Typography>
          <Box sx={{
            p: 1.5,
            bgcolor: 'action.hover',
            borderRadius: 1,
            border: '1px solid',
            borderColor: 'divider'
          }}>
            <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'error.main' }}>
              "{subcategoryToDelete}"
            </Typography>
          </Box>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button
            onClick={handleCancelDelete}
            color="inherit"
            variant="outlined"
            size="small"
            sx={{ textTransform: 'none', flex: 1 }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirmDelete}
            variant="contained"
            color="error"
            size="small"
            startIcon={<DeleteIcon />}
            sx={{
              textTransform: 'none',
              fontWeight: 'bold',
              flex: 1
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
};

export default AddTransactionModal;
