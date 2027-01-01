import { isSameDay, isSameMonth } from 'date-fns';

/**
 * What Home shows after midnight, in an app that stayed open since `seen`. null if it is still the same day.
 * Only what was on today moves on: a month or a page of the book that the person went to stays.
 */
export const afterNewDay = ({ seen, now, month, bookDay }) => {
  if (isSameDay(seen, now)) return null;
  if (!isSameMonth(month, seen)) return { month, bookDay };
  const stays = isSameMonth(seen, now) && bookDay !== seen.getDate();
  return { month: now, bookDay: stays ? bookDay : now.getDate() };
};
