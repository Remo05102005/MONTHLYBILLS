import React, { lazy, useState } from 'react';

const KEY = 'reloadedForUpdate';
const AGAIN_AFTER = 60 * 1000;

/**
 * After a new version goes live, an app that is still open asks for files that no longer exist.
 * One reload brings the new version. Not twice in a row, and not offline, where a reload would lose the page.
 */
export const reloadForUpdate = (reload = () => window.location.reload()) => {
  if (navigator.onLine === false) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < AGAIN_AFTER) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch (e) {
    return false; // without a note, this could reload for ever
  }
  reload();
  return true;
};

/** Like React.lazy, but it tries again once and then reloads for a new version. */
export const loadOrReload = (load, reload) =>
  load()
    .catch(() => new Promise((resolve) => setTimeout(resolve, 800)).then(load))
    .catch((error) => {
      if (reloadForUpdate(reload)) return new Promise(() => {}); // the page is on its way out
      throw error;
    });

/**
 * A page or part that is loaded when it is first shown. With preload() it is fetched before that. Then it opens at
 * once: with React.lazy alone a spinner would still show for half a second, although everything is there.
 */
export default function lazyPage(load) {
  let Loaded = null;
  const fetchPage = () => load().then((module) => { Loaded = module.default; return module; });
  const Lazy = lazy(() => loadOrReload(fetchPage));
  function LazyPage(props) {
    const [Page] = useState(() => Loaded || Lazy);
    return <Page {...props} />;
  }
  /** Never fails: if it does not work now, opening the page tries again. */
  LazyPage.preload = () => fetchPage().catch(() => {});
  return LazyPage;
}
