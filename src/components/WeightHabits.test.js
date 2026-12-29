import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { format } from 'date-fns';

const mockSave = jest.fn(async () => {});
jest.mock('../firebase/weight', () => ({ saveDailyLog: (...args) => mockSave(...args) }));
const WeightHabits = require('./WeightHabits').default;

const today = format(new Date(), 'yyyy-MM-dd');
let root, box;
const show = (daily) => act(async () => root.render(<WeightHabits uid="u1" daily={daily} />));
const type = (input, value) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const save = () => act(async () => { [...box.querySelectorAll('button')].find((b) => /save/i.test(b.textContent)).click(); });
beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { mockSave.mockClear(); box = document.body.appendChild(document.createElement('div')); root = createRoot(box); });
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

test("saving before today's values have loaded does not erase them", async () => {
  await show({});
  await save();
  expect(mockSave).not.toHaveBeenCalled();
  await type(box.querySelector('input'), '3');
  await save();
  expect(mockSave).toHaveBeenCalledWith('u1', today, { water: 3 });
});

test('clearing a loaded value removes only that one', async () => {
  await show({ [today]: { water: 3, steps: 500 } });
  await type(box.querySelector('input'), '');
  await save();
  expect(mockSave).toHaveBeenCalledWith('u1', today, { water: null, steps: 500 });
});
