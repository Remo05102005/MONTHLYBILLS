const nameLoadedFiles = () => {
  const loaded = performance.getEntriesByType('resource')
    .map((entry) => new URL(entry.name))
    .filter((url) => url.origin === window.location.origin && url.pathname.startsWith('/static/'))
    .map((url) => url.pathname);
  navigator.serviceWorker.ready.then(({ active }) => active?.postMessage({ loaded: [...new Set(loaded)] })).catch(() => {});
};

/** Lets the app open without internet: see public/sw.js. If this fails, the app works as it does without it. */
export default function startOffline() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  // After the first screen, so that it does not take internet away from it.
  setTimeout(() => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(() => {
      nameLoadedFiles();
      setTimeout(nameLoadedFiles, 15000); // and the parts that load a little later
    }).catch(() => {});
  }, 3000);
}
