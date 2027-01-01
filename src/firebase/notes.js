import { addData, getData, subscribeToData, updateData } from './database';
import { learn } from './outbox';
import { moveToTrash, undoDelete } from './trash';

// Overall notes: text that belongs to no day. users/{uid}/notes/{id} = { text, createdAt, updatedAt }
// The notes of a day are something else: they stand with the expenses, in transactions.js.

export const addNoteToDB = (uid, text) => {
  const now = new Date().toISOString();
  return addData(`users/${uid}/notes`, { text, createdAt: now, updatedAt: now });
};

export const updateNoteInDB = (uid, id, text) =>
  updateData(`users/${uid}/notes/${id}`, { text, updatedAt: new Date().toISOString() });

export const deleteNoteFromDB = (uid, id) => moveToTrash(uid, `notes/${id}`);

export const undoNoteDelete = (uid, id) => undoDelete(uid, id);

export const subscribeToNotes = (uid, callback) => subscribeToData(`users/${uid}/notes`, callback);

/** All of them once, with those that are not sent yet. */
export const fetchNotes = async (uid) => learn(uid, 'notes', await getData(`users/${uid}/notes`));
