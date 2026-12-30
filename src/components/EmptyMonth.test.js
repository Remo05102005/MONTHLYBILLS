import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import EmptyMonth from './EmptyMonth';

global.IS_REACT_ACT_ENVIRONMENT = true;

test('names the month, and its button adds an expense', () => {
  const box = document.createElement('div');
  document.body.appendChild(box);
  const root = createRoot(box);
  const onAdd = jest.fn();
  act(() => root.render(<EmptyMonth month={new Date(2026, 11, 1)} onAdd={onAdd} />));
  expect(box.textContent).toContain('Nothing in December yet');
  act(() => { box.querySelector('button').click(); });
  expect(onAdd).toHaveBeenCalled();
  act(() => root.unmount());
});
