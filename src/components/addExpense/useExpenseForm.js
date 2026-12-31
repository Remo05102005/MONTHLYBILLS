import { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { removeUndefined } from '../../utils/cleanObject';
import { expenseCategories } from '../../constants/categories';
import {
  findMistakes, findNoteMistakes, getDefaultDateForMonth, getSubcategoryDisplayName, readTypedAmount, subcategoryToSave,
} from '../../core/expenseEntry';
import { saveCustomSubcategory, getCustomSubcategories, lastSeenSubcategories, checkSubcategoryExists, deleteCustomSubcategory } from '../../firebase/customSubcategories';
import { syncWidgets } from '../../firebase/widget';
import { blurActive, haptic } from './touch';

const incomeCategories = ['Salary', 'Others'];

/** Everything the add expense form remembers and does. The other files in this folder only show it. */
const useExpenseForm = ({ open, onClose, onSave, initialData, selectedMonth, day, onCustomSubcategoryAdded, currentUser }) => {
  const [transactionType, setTransactionType] = useState('expense');
  const [category, setCategory] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [amountFocused, setAmountFocused] = useState(false);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date());
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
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
  // Where the form is now, for work that ends later: the person may be in another category or another entry by then.
  const place = useRef('');
  place.current = `${openSessionId}|${transactionType}|${category}`;

  // Before the form can be seen. Later, it would also clear a digit that was typed at once.
  useLayoutEffect(() => {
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
      setSaving(false);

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
        setDate(day || getDefaultDateForMonth(selectedMonth));
        setErrors({});
        setPickerStep('categories');
        pendingRawSubCategoryRef.current = null;
      }
    }
  }, [open, initialData, selectedMonth, day]);

  // Fetch custom subcategories when category changes
  useEffect(() => {
    let cancelled = false;
    const fetchCustomSubcategories = async () => {
      if (category && currentUser) {
        const last = lastSeenSubcategories(currentUser.uid, category);
        if (last) setCustomSubcategories(last);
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

  const isIncome = transactionType === 'income';
  const isNote = transactionType === 'note';
  // A saved expense or income cannot become a note: its amount and category would be lost.
  const types = initialData?.id && initialData.type !== 'note' ? ['expense', 'income'] : ['expense', 'income', 'note'];

  // ---- Validation / save --------------------------------------------------

  const validateForm = () => {
    const newErrors = isNote
      ? findNoteMistakes(description)
      : findMistakes({ category, subCategory, otherTextValue, amount, customSubcategories });

    setErrors(newErrors);
    if (newErrors.category) setPickerStep('categories');
    else if (newErrors.subCategory) setPickerStep('subcategories');
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (saving || !validateForm()) {
      return;
    }

    const id = initialData && initialData.id ? initialData.id : undefined;
    // A note is only its words and its day. An amount typed before the switch to Note is not saved with it.
    const transaction = removeUndefined(isNote ? { id, type: 'note', description: description.trim(), date: date.toISOString() } : {
      id,
      type: transactionType,
      category: category,
      subCategory: subcategoryToSave({ category, subCategory, otherTextValue }),
      amount: parseFloat(amount),
      description: description || undefined,
      date: date.toISOString(),
    });

    // The sheet closes only when it is saved. After a failure everything that was typed is still here.
    setSaving(true);
    let saved = false;
    try {
      saved = (await onSave(transaction)) !== false;
    } finally {
      setSaving(false);
    }
    if (saved) onClose();
  };

  // ---- Closing ------------------------------------------------------------

  const hasEntry = initialData ? true : !!(amount || category || description || otherTextValue);
  const isDirty = touched && hasEntry;

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      blurActive();
      setConfirmDiscard(true);
    } else {
      onClose();
    }
  };

  // ---- Field handlers -----------------------------------------------------

  const handleTypeChange = (newType) => {
    if (newType === transactionType) return;
    pendingRawSubCategoryRef.current = null;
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

  const handleDescriptionChange = (text) => {
    setDescription(text);
    setTouched(true);
    setErrors(prev => (prev.note ? { ...prev, note: '' } : prev));
  };

  const handleAmountChange = (event) => {
    const value = readTypedAmount(event.target.value);
    if (value !== null) {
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
      pendingRawSubCategoryRef.current = null;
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
    pendingRawSubCategoryRef.current = null; // what is picked now counts, not what was saved before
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
    pendingRawSubCategoryRef.current = null;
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

    const from = place.current;
    try {
      setIsSavingCustomSubcategory(true);
      const exists = await checkSubcategoryExists(currentUser.uid, category, name);
      if (exists) {
        if (place.current === from) setCustomSubcategoryError('This subcategory already exists');
        return;
      }

      await saveCustomSubcategory(currentUser.uid, category, name);
      syncWidgets(currentUser.uid); // the phone widget offers it too
      // Notify parent component that a custom subcategory was added
      if (onCustomSubcategoryAdded) {
        onCustomSubcategoryAdded();
      }
      if (place.current !== from) return;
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
    } catch (error) {
      console.error('Error saving custom subcategory:', error);
      if (place.current === from) setCustomSubcategoryError('Failed to save. Please try again.');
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
      syncWidgets(currentUser.uid);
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

  const categories = isIncome ? incomeCategories : Object.keys(expenseCategories);
  const predefinedSubcategories = expenseCategories[category] || [];
  const customNames = customSubcategories.map(getSubcategoryDisplayName);
  const allSubcategories = [...(category === 'Others' ? ['Other'] : []), ...predefinedSubcategories, ...customNames];

  return {
    transactionType, category, subCategory, amount, amountFocused, description, date, errors, saving, confirmDiscard, dateOpen,
    customSubcategoryInput, showCustomSubcategoryInput, isSavingCustomSubcategory, customSubcategoryError,
    showOtherTextBox, otherTapped, otherTextValue, deleteConfirmOpen, subcategoryToDelete, pickerStep, longPressFired,
    isIncome, isNote, types, categories, customNames, allSubcategories,
    setAmountFocused, setDate, setErrors, setTouched, setConfirmDiscard, setDateOpen,
    setCustomSubcategoryInput, setShowCustomSubcategoryInput, setCustomSubcategoryError, setOtherTextValue, setPickerStep,
    handleSave, requestClose, handleTypeChange, handleDescriptionChange, handleAmountChange, handleCategorySelect, handleSubcategorySelect, handleOtherSelect,
    handleSaveCustomSubcategory, cancelNewSubcategory, openDeleteConfirm, startLongPress, cancelLongPress, handleConfirmDelete, handleCancelDelete,
  };
};

export default useExpenseForm;
