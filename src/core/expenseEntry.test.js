import {
  findMistakes, formatAmountDisplay, getDefaultDateForMonth, getSubcategoryDisplayName, readTypedAmount, subcategoryToSave,
} from './expenseEntry';

test.each([
  ['1250', '1250'],
  ['1,250', '1250'],
  ['1,25,000.50', '125000.50'],
  ['12,5', '12.5'],
  ['₹ 99', '99'],
  ['.5', '0.5'],
  ['7.', '7.'],
  ['', ''],
  ['1.234', null],
  ['1234567890', null],
  ['12a', null],
  ['-5', null],
])('typing "%s" gives %s', (typed, amount) => expect(readTypedAmount(typed)).toBe(amount));

test('an amount is shown in Indian groups, also while it is typed', () => {
  expect(formatAmountDisplay('')).toBe('');
  expect(formatAmountDisplay('125000')).toBe('1,25,000');
  expect(formatAmountDisplay('12500.')).toBe('12,500.');
  expect(formatAmountDisplay('12500.50')).toBe('12,500.50');
});

describe('what is missing', () => {
  const entry = { category: 'Vegetables', subCategory: '', otherTextValue: '', amount: '10', customSubcategories: [] };
  const wrong = (changes) => Object.keys(findMistakes({ ...entry, ...changes }));

  test('nothing, for a category without subcategories', () => expect(wrong({})).toEqual([]));
  test('category and amount', () => expect(wrong({ category: '', amount: '' })).toEqual(['category', 'amount']));
  test('an amount of 0 or without digits', () => {
    expect(wrong({ amount: '0' })).toEqual(['amount']);
    expect(wrong({ amount: '.' })).toEqual(['amount']);
  });
  test('a subcategory, when there is one to pick', () => {
    expect(wrong({ category: 'Petrol' })).toEqual(['subCategory']);
    expect(wrong({ customSubcategories: [{ name: 'Mango' }] })).toEqual(['subCategory']);
    expect(wrong({ category: 'Petrol', subCategory: 'Bike' })).toEqual([]);
  });
  test('the text of Others', () => {
    expect(wrong({ category: 'Others' })).toEqual(['subCategory']);
    expect(wrong({ category: 'Others', subCategory: 'Other', otherTextValue: ' ' })).toEqual(['subCategory']);
    expect(wrong({ category: 'Others', subCategory: 'Other', otherTextValue: 'Gift' })).toEqual([]);
  });
});

test('the saved subcategory is the typed text only for "Other" of Others', () => {
  expect(subcategoryToSave({ category: 'Others', subCategory: 'Other', otherTextValue: ' Gift ' })).toBe('Gift');
  expect(subcategoryToSave({ category: 'Others', subCategory: 'Loan', otherTextValue: '' })).toBe('Loan');
  expect(subcategoryToSave({ category: 'Others', subCategory: 'Other', otherTextValue: '' })).toBeUndefined();
  expect(subcategoryToSave({ category: 'Petrol', subCategory: 'Bike', otherTextValue: '' })).toBe('Bike');
  expect(subcategoryToSave({ category: 'Milk', subCategory: '', otherTextValue: '' })).toBeUndefined();
});

test('subcategories are named in every form that the database holds', () => {
  expect(['Mango', { name: 'Mango' }, { Mango: true }].map(getSubcategoryDisplayName)).toEqual(['Mango', 'Mango', 'Mango']);
});

describe('the first date of a new entry', () => {
  beforeAll(() => jest.useFakeTimers().setSystemTime(new Date(2026, 2, 31, 9)));
  afterAll(() => jest.useRealTimers());

  test('is now, in this month', () => expect(getDefaultDateForMonth(new Date(2026, 2, 1))).toEqual(new Date(2026, 2, 31, 9)));
  test('stays inside another month that is shorter', () => expect(getDefaultDateForMonth(new Date(2026, 1, 1))).toEqual(new Date(2026, 1, 28, 9)));
});
