import { expenseCategories } from '../constants/categories';

/** What the add expense form works out, without a screen or a database. */

// Default date for a brand-new transaction: if the user is currently browsing
// a past/future month, default into that month (clamped to a valid day) instead
// of always defaulting to today — otherwise a transaction added while viewing
// an old month silently lands in the current month's bucket.
export const getDefaultDateForMonth = (selectedMonth) => {
  const today = new Date();
  if (
    !selectedMonth ||
    (selectedMonth.getFullYear() === today.getFullYear() && selectedMonth.getMonth() === today.getMonth())
  ) {
    return today;
  }
  const lastDayOfSelectedMonth = new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 0).getDate();
  const day = Math.min(today.getDate(), lastDayOfSelectedMonth);
  // At the present time of day, and not at midnight, which would show as a time that nobody chose.
  return new Date(selectedMonth.getFullYear(), selectedMonth.getMonth(), day, today.getHours(), today.getMinutes(), today.getSeconds());
};

// Custom subcategories can come back from Firebase in a couple of shapes
// (a plain string, { name: ... }, or a legacy { subcategoryName: true } map) —
// normalize to the display name used for chip labels/matching.
export const getSubcategoryDisplayName = (subCat) => {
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
export const formatAmountDisplay = (raw) => {
  if (!raw) return '';
  const [intPart, decPart] = raw.split('.');
  const grouped = Number(intPart || '0').toLocaleString('en-IN');
  return decPart !== undefined ? `${grouped}.${decPart}` : grouped;
};

/** The amount that was typed, without signs that only group the digits. null when it cannot be an amount. */
export const readTypedAmount = (typed) => {
  let value = typed.replace(/[₹\s]/g, '');
  // A comma is a decimal sign on some keyboards, but in "1,250" or "1,25,000.50" it only groups the digits.
  if (/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?$/.test(value)) value = value.replace(/,/g, '');
  else value = value.replace(',', '.');
  if (value.startsWith('.')) value = `0${value}`;
  return value === '' || /^\d{0,9}(\.\d{0,2})?$/.test(value) ? value : null;
};

/** What is missing or wrong, by field. Empty when the entry can be saved. */
export const findMistakes = ({ category, subCategory, otherTextValue, amount, customSubcategories }) => {
  const mistakes = {};

  if (!category) {
    mistakes.category = 'Pick a category';
  }

  // Check if category has subcategories and subcategory is required
  const hasPredefinedSubcategories = expenseCategories[category] && expenseCategories[category].length > 0;
  const hasCustomSubcategories = customSubcategories && customSubcategories.length > 0;

  // For Others category, always require a subcategory (either custom or "Other" with text)
  if (category === 'Others') {
    if (!subCategory) {
      mistakes.subCategory = 'Pick a subcategory';
    } else if (subCategory === 'Other' && !otherTextValue.trim()) {
      mistakes.subCategory = 'Say what it was for';
    }
  } else if ((hasPredefinedSubcategories || hasCustomSubcategories) && !subCategory) {
    mistakes.subCategory = 'Pick a subcategory';
  }

  if (!amount) {
    mistakes.amount = 'Enter an amount';
  } else if (isNaN(amount) || !(parseFloat(amount) > 0)) {
    mistakes.amount = 'Enter a valid amount';
  }

  return mistakes;
};

/** The same for a note, which has only its text. */
export const findNoteMistakes = (text) => (text.trim() ? {} : { note: 'Write something first' });

/** The subcategory that is saved. For "Other" of Others it is the text that was typed. */
export const subcategoryToSave = ({ category, subCategory, otherTextValue }) => {
  if (category !== 'Others') return subCategory || undefined;
  // A one-time value. It is NOT saved to Firebase as a reusable custom subcategory.
  if (subCategory === 'Other' && otherTextValue.trim()) return otherTextValue.trim();
  return subCategory && subCategory !== 'Other' ? subCategory : undefined;
};
