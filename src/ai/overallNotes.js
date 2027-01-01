import { format } from 'date-fns';
import { findNotes, noteList } from '../core/notes';
import { addNoteToDB, fetchNotes, updateNoteInDB } from '../firebase/notes';
import { read, toText, write } from './toolParts';

// The tools for overall notes, which belong to no day. The notes of a day are in tools.js. See there how a tool is made.

const READ_AT_MOST = 5000; // letters of one note

const day = (value) => {
  const date = new Date(value || NaN);
  return Number.isNaN(date.getTime()) ? undefined : format(date, 'yyyy-MM-dd');
};

export default function overallNoteTools({ uid, noteText, maxNote }) {
  const load = async () => noteList(await read(fetchNotes(uid)));
  const fields = (text) => [{ name: 'text', label: 'Note', kind: 'long', value: text, max: maxNote }];

  return [
    {
      label: 'Reading your overall notes',
      about: ({ text }) => (text ? `"${toText(text, 40)}"` : ''),
      found: (r) => `${r.found} ${r.found === 1 ? 'note' : 'notes'}`,
      declaration: {
        name: 'find_overall_notes',
        description: 'The overall notes: text that the person keeps in general and that belongs to no day, such as account details, plans or things to remember. Day notes are in find_notes. Also gives the id of a note, needed before changing it.',
        parameters: {
          type: 'object',
          properties: {
            text: { type: 'string', description: 'Words to look for. Commas between alternatives. Leave out for all notes' },
            limit: { type: 'integer', description: 'How many to read yourself, the latest first, 1 to 25. 10 if left out' },
          },
        },
      },
      run: async ({ text, limit }, context) => {
        const all = await load();
        const wanted = String(text || '').split(',').filter((words) => words.trim());
        const list = wanted.length ? all.filter((note) => wanted.some((words) => findNotes([note], words).length)) : all;
        return {
          result_id: context.keep({
            count: list.length,
            records: list.map((note) => ({ date: day(note.updatedAt) || format(new Date(), 'yyyy-MM-dd'), name: 'Overall note', is_note: true, note: toText(note.text, 1000) })),
          }),
          found: list.length,
          all_overall_notes: all.length,
          notes: list.slice(0, Math.min(25, Math.max(1, Math.floor(Number(limit)) || 10)))
            .map((note) => ({ id: note.id, last_changed: day(note.updatedAt), text: toText(note.text, READ_AT_MOST) })),
        };
      },
    },
    {
      label: 'Preparing the note',
      declaration: {
        name: 'add_overall_note',
        description: 'Writes an overall note, which belongs to no day. Use it when they say overall, general or global note, or want something kept that has nothing to do with a day. What happened on a day is add_note. The app asks the person to confirm it.',
        parameters: { type: 'object', properties: { text: { type: 'string', description: 'In their own words and language. The first line is shown as the title' } }, required: ['text'] },
      },
      prepare: async (args) => {
        const text = noteText(args.text);
        return {
          title: 'Add this overall note?',
          lines: [{ label: 'Note', value: text }],
          fields: fields(text),
          done: `the overall note "${toText(text, 60)}"`,
          save: () => write(addNoteToDB(uid, text)),
        };
      },
    },
    {
      label: 'Preparing the change',
      declaration: {
        name: 'change_overall_note',
        description: 'Changes the text of one overall note, also to add something to it. Get its id and text from find_overall_notes first. The app asks the person to confirm it.',
        parameters: {
          type: 'object',
          properties: { id: { type: 'string' }, text: { type: 'string', description: 'The whole new text, with what stays the same' } },
          required: ['id', 'text'],
        },
      },
      prepare: async (args) => {
        const before = (await load()).find((note) => note.id === args.id);
        if (!before) throw new Error('There is no such overall note. Look it up with find_overall_notes');
        // Only its beginning was read, so a new text would lose the rest.
        if (before.text.length > maxNote) throw new Error('This note is too long to change here. The person can edit it under Overall notes');
        const text = noteText(args.text);
        if (text === before.text) throw new Error('Nothing would change');
        return {
          title: 'Change this overall note?',
          lines: [{ label: 'Note', value: text, was: before.text }],
          fields: fields(text),
          done: `the change to the overall note "${toText(text, 60)}"`,
          save: () => write(updateNoteInDB(uid, before.id, text)),
        };
      },
    },
  ];
}
