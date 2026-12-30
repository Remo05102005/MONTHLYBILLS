// Only this small file changes with every version. The app itself comes in parts, and the largest part, the libraries,
// keeps its name for as long as they stay the same: then the phone does not download it again after an update.
// scripts/preload-start.js names the parts in index.html, so that they load together with this file.

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const start = (triesLeft) => import('./start').catch(async (error) => {
  if (!triesLeft) throw error;
  await wait(1500);
  return start(triesLeft - 1);
});

// Meanwhile, and if it stays that way, the script in index.html says that the app could not start.
start(3).catch((error) => console.error('The app could not be loaded:', error));
