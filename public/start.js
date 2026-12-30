// If the app's own files cannot start, no code of the app is there to say so. "starting" is gone once the app shows.
window.addEventListener('error', function (event) {
  if (event.target !== window && event.target.tagName !== 'SCRIPT') return;
  var show = function () {
    var starting = document.getElementById('starting');
    if (!starting) return;
    starting.className = 'app-failed';
    starting.setAttribute('role', 'alert');
    starting.innerHTML = '<div><h2>The app could not start</h2><p>Your saved data is safe. Check your internet and try again.</p><button type="button">Load again</button></div>';
    starting.querySelector('button').onclick = function () { window.location.reload(); };
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
  else show();
}, true);
