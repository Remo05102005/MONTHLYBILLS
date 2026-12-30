// Only this small file changes with every version. The app itself comes in parts, and the largest part, the libraries,
// keeps its name for as long as they stay the same: then the phone does not download it again after an update.
// scripts/preload-start.js names the parts in index.html, so that they load together with this file.

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const start = (triesLeft) => import('./start').catch(async (error) => {
  if (!triesLeft) throw error;
  await wait(1500);
  return start(triesLeft - 1);
});

start(3).catch((error) => {
  console.error('The app could not be loaded:', error);
  const root = document.getElementById('root');
  root.innerHTML = '<div style="padding:20vh 24px;text-align:center;font:16px Roboto,sans-serif">'
    + '<p>The app could not be loaded. Check your internet.</p>'
    + '<button type="button" style="font:inherit;padding:12px 24px">Try again</button></div>';
  root.querySelector('button').onclick = () => window.location.reload();
});
