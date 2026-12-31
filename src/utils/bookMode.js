const KEY = 'bookMode';

/** Home as a book with one day on each page, instead of one page to scroll. Chosen in the profile, for this phone. */
export const isBookMode = () => {
  try { return localStorage.getItem(KEY) === 'on'; } catch (e) { return false; }
};

export const setBookMode = (on) => {
  try {
    if (on) localStorage.setItem(KEY, 'on');
    else localStorage.removeItem(KEY);
  } catch (e) { /* a browser without storage shows the page to scroll */ }
};
