import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';

// The person goes on while the database is slow. Its late answer must not change what they chose since.

const mockUser = { uid: 'u1' };
const mockAsked = {}; // category -> the function that answers
let mockSaved = null;
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: mockUser }) }));
jest.mock('../firebase/widget', () => ({ syncWidgets: () => {} }));
jest.mock('../firebase/customSubcategories', () => ({
  getCustomSubcategories: (uid, category) => new Promise((resolve) => { mockAsked[category] = resolve; }),
  lastSeenSubcategories: () => undefined,
  checkSubcategoryExists: async () => false,
  saveCustomSubcategory: () => new Promise((resolve) => { mockSaved = resolve; }),
}));
const useExpenseForm = require('./addExpense/useExpenseForm').default;
const ManageSubcategories = require('./ManageSubcategories').default;

let root, box, form;
const show = (element) => act(async () => root.render(element));
const Form = (props) => { form = useExpenseForm({ onClose() {}, onSave() {}, currentUser: mockUser, ...props }); return null; };
beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { box = document.body.appendChild(document.createElement('div')); root = createRoot(box); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

const entry = { id: 'a', type: 'expense', category: 'Others', subCategory: 'Gift for Ravi', amount: 10, date: '2026-06-01T10:00:00.000Z' };

test('the text of an old entry is shown when the list arrives', async () => {
  await show(<Form open initialData={entry} />);
  await act(async () => mockAsked.Others([{ name: 'Temple' }]));
  expect(form).toMatchObject({ subCategory: 'Other', otherTextValue: 'Gift for Ravi', showOtherTextBox: true });
});

test('a subcategory picked before the list arrives stays picked', async () => {
  await show(<Form open initialData={entry} />);
  await act(async () => form.handleSubcategorySelect('Temple'));
  await act(async () => mockAsked.Others([{ name: 'Temple' }]));
  expect(form).toMatchObject({ category: 'Others', subCategory: 'Temple', showOtherTextBox: false });
});

test('a new subcategory that is saved late is not put into another category', async () => {
  await show(<Form open />);
  await act(async () => form.handleCategorySelect('Milk'));
  await act(async () => form.setCustomSubcategoryInput('Buffalo'));
  await act(async () => { form.handleSaveCustomSubcategory(); });
  await act(async () => form.handleCategorySelect('Eggs'));
  await act(async () => mockSaved());
  expect(form).toMatchObject({ category: 'Eggs', subCategory: '', customNames: [], isSavingCustomSubcategory: false });
});

test('the list of a category never appears under the next one', async () => {
  await show(<ManageSubcategories open onClose={() => {}} />);
  const picker = document.querySelector('[role="combobox"]');
  await act(async () => picker.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })));
  const milk = [...document.querySelectorAll('[role="option"]')].find((option) => option.textContent === 'Milk');
  await act(async () => milk.click());
  await act(async () => mockAsked.Milk([{ name: 'Buffalo' }]));
  await act(async () => mockAsked.Others([{ name: 'Temple' }]));
  expect(document.body.textContent).toContain('Buffalo');
  expect(document.body.textContent).not.toContain('Temple');
});
