import { addDays, format, isSameDay, isSameYear } from 'date-fns';

export const CATEGORIES = [
  { value: 'personal', label: 'Personal' },
  { value: 'work', label: 'Work' },
  { value: 'shopping', label: 'Shopping' },
  { value: 'health', label: 'Health' },
];

export const categoryLabel = (value) => CATEGORIES.find((c) => c.value === value)?.label || value;

/** The deadline as a Date, or null when there is none or it cannot be read. */
export const dueOf = (todo) => {
  const due = todo.dueDate ? new Date(todo.dueDate) : null;
  return due && !Number.isNaN(due.getTime()) ? due : null;
};

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Open tasks: the nearest deadline first, then those without one, newest first. Done tasks: the last one done first. */
export const splitTodos = (todos, { search = '', category = '' } = {}) => {
  const wanted = search.trim().toLowerCase();
  const shown = todos.filter((t) => (!category || t.category === category)
    && (!wanted || `${t.title || ''}\n${t.description || ''}`.toLowerCase().includes(wanted)));
  const open = shown.filter((t) => !t.completed).sort((a, b) => {
    const [x, y] = [dueOf(a), dueOf(b)];
    if (x && y) return x - y;
    if (x || y) return x ? -1 : 1;
    return byText(String(b.createdAt || ''), String(a.createdAt || ''));
  });
  const last = (t) => String(t.updatedAt || t.createdAt || '');
  const done = shown.filter((t) => t.completed).sort((a, b) => byText(last(b), last(a)));
  return { open, done };
};

export const dueText = (due, now = new Date()) => {
  const time = format(due, 'h:mm a');
  if (isSameDay(due, now)) return `Today, ${time}`;
  if (isSameDay(due, addDays(now, 1))) return `Tomorrow, ${time}`;
  if (isSameDay(due, addDays(now, -1))) return `Yesterday, ${time}`;
  return format(due, isSameYear(due, now) ? 'd MMM, h:mm a' : 'd MMM yyyy, h:mm a');
};

/** What <input type="datetime-local"> reads and gives back, in local time. */
export const toInput = (date) => (date ? format(date, "yyyy-MM-dd'T'HH:mm") : '');

const at = (date, hour) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour);

export const quickDates = (now = new Date()) => [
  ...(now.getHours() < 18 ? [{ label: 'This evening', date: at(now, 18) }] : []),
  { label: 'Tomorrow', date: at(addDays(now, 1), 9) },
  { label: 'In a week', date: at(addDays(now, 7), 9) },
];
