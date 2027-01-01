import { useEffect, useState } from 'react';
import { subscribeToNotes } from '../firebase/notes';
import { noteList } from '../core/notes';

/** The overall notes of this person, as they change. null until they are known. */
export default function useNotes(uid) {
  const [notes, setNotes] = useState(null);
  useEffect(() => {
    if (!uid) return undefined;
    const stop = subscribeToNotes(uid, (value) => setNotes(noteList(value)));
    return () => { stop(); setNotes(null); };
  }, [uid]);
  return notes;
}
