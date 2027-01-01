import { format, isSameDay, isSameYear } from 'date-fns';

/** The overall notes as a list, the one written or changed last first. */
export const noteList = (notes) => Object.entries(notes || {})
  .filter(([, note]) => note && typeof note.text === 'string')
  .map(([id, note]) => ({ ...note, id }))
  .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

/** Those with all the words of `search`, in any order. */
export const findNotes = (notes, search) => {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return notes.filter(({ text }) => words.every((word) => text.toLowerCase().includes(word)));
};

/** The first line stands as the title, and the rest below it. */
export const noteParts = (text) => {
  const [title, ...rest] = text.trim().split('\n');
  return { title: title.trim(), rest: rest.join('\n').trim() };
};

/** When it was last written, such as "Today, 9:05 am". Empty if that is not known. */
export const noteDay = ({ updatedAt }, now = new Date()) => {
  const day = new Date(updatedAt || NaN);
  if (Number.isNaN(day.getTime())) return '';
  if (isSameDay(day, now)) return `Today, ${format(day, 'h:mm aaa')}`;
  return format(day, isSameYear(day, now) ? 'd MMM' : 'd MMM yyyy');
};
