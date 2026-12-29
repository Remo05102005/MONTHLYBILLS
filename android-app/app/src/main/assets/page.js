// Runs in the web app before its own code, only inside the Android app. An Android WebView cannot save a file that
// the page made, has no share sheet and does not copy pictures: here those go to the app (PageBridge.kt).
(() => {
  if (window.top !== window || window.phoneBack) return;
  const phone = () => window.aadhayavyayaPhone;

  // ---- Files to the app, in parts ----
  const PART = 384 * 1024;
  const open = new Map();
  let last = 0;

  const listen = () => {
    if (phone().onmessage) return;
    phone().onmessage = (event) => {
      const { id, error } = JSON.parse(event.data);
      const call = open.get(id);
      if (!call) return;
      open.delete(id);
      if (error) call.reject(new DOMException(error, 'DataError'));
      else call.resolve();
    };
  };

  const base64 = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  const send = async (action, files, about = {}) => {
    listen();
    const id = ++last;
    const post = (message) => phone().postMessage(JSON.stringify({ id, ...message }));
    const done = new Promise((resolve, reject) => open.set(id, { resolve, reject }));
    done.catch(() => {}); // the caller hears of it below
    post({ kind: 'begin', action, title: about.title || '', text: about.text || '', files: files.map(({ name, blob }) => ({ name, type: blob.type })) });
    try {
      for (let file = 0; file < files.length; file += 1) {
        const { blob } = files[file];
        for (let at = 0; at < blob.size; at += PART) post({ kind: 'part', file, data: await base64(blob.slice(at, at + PART)) });
      }
    } catch (error) {
      open.delete(id);
      post({ kind: 'cancel' });
      throw error;
    }
    post({ kind: 'end' });
    return done;
  };

  // ---- Links to a file that the page made ----
  // The page often drops the address right after the click, before the file could be read. So the file is kept a while.
  const blobs = new Map();
  const make = URL.createObjectURL.bind(URL);
  const drop = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (object) => {
    const url = make(object);
    if (object instanceof Blob) blobs.set(url, object);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    drop(url);
    setTimeout(() => blobs.delete(url), 2000);
  };

  const ENDINGS = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'text/csv': 'csv', 'application/json': 'json' };
  const fileOf = (link) => {
    const blob = link && blobs.get(link.href);
    if (!blob) return null;
    const save = link.hasAttribute('download');
    if (!save && link.target !== '_blank') return null;
    const ending = ENDINGS[blob.type.split(';')[0]];
    return { save, blob, name: link.download || blob.name || (ending ? `Aadhayavyaya.${ending}` : 'Aadhayavyaya') };
  };
  const take = (link) => {
    const file = fileOf(link);
    if (!file || !phone()) return false;
    send(file.save ? 'save' : 'open', [file]).catch((error) => console.error('Not handed to the phone:', error));
    return true;
  };
  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element && event.target.closest('a[href^="blob:"]');
    if (link && take(link)) event.preventDefault();
  }, true);
  // Links that are clicked by the page and are in no document: no event passes by above.
  const { click } = HTMLElement.prototype;
  HTMLAnchorElement.prototype.click = function clickLink() {
    if (this.isConnected || !take(this)) click.call(this);
  };
  const { dispatchEvent } = EventTarget.prototype;
  HTMLAnchorElement.prototype.dispatchEvent = function dispatchToLink(event) {
    if (event.type === 'click' && !this.isConnected && take(this)) return true;
    return dispatchEvent.call(this, event);
  };

  // ---- Share ----
  const shareable = (data) => {
    if (!data) return false;
    if (data.files !== undefined) return data.files.length > 0 && data.files.length <= 20 && [...data.files].every((f) => f instanceof File);
    return Boolean(data.text || data.url || data.title);
  };
  const define = (name, value) => Object.defineProperty(navigator, name, { value, configurable: true, writable: true });
  define('canShare', (data) => Boolean(phone()) && shareable(data));
  define('share', async (data) => {
    if (!phone() || !shareable(data)) throw new TypeError('This cannot be shared.');
    const files = [...(data.files || [])].map((file) => ({ name: file.name, blob: file }));
    await send('share', files, { title: data.title, text: [data.text, data.url].filter(Boolean).join('\n') });
  });

  // ---- Copy a picture ----
  if (navigator.clipboard && navigator.clipboard.write) {
    const write = navigator.clipboard.write.bind(navigator.clipboard);
    navigator.clipboard.write = async (items) => {
      const item = [...items].find((i) => i.types.includes('image/png'));
      if (!item || !phone()) return write(items);
      return send('copy', [{ name: 'picture.png', blob: await item.getType('image/png') }]);
    };
  }

  // ---- Back closes what lies over the page, like in any app ----
  window.phoneBack = () => {
    const top = [...document.querySelectorAll('.MuiModal-root, .MuiDialog-root')]
      .filter((m) => m.getAttribute('aria-hidden') !== 'true' && getComputedStyle(m).visibility !== 'hidden').pop();
    if (!top) return false;
    const target = top.contains(document.activeElement) ? document.activeElement : top.querySelector('[tabindex="-1"]') || top;
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
    return true;
  };

  // ---- The colors at the top and bottom edge, for the bars of the phone ----
  const colorAt = (y) => {
    let [r, g, b, open_] = [0, 0, 0, 1];
    for (const element of document.elementsFromPoint(window.innerWidth / 2, y)) {
      const style = getComputedStyle(element);
      // Of a gradient, such as on the login page, the first color is at the top and the last one at the bottom.
      const colors = /gradient/.test(style.backgroundImage) && style.backgroundImage.match(/rgba?\([^)]*\)/g);
      const found = (colors ? colors[y < window.innerHeight / 2 ? 0 : colors.length - 1] : style.backgroundColor).match(/[\d.]+/g);
      if (!found) continue;
      const [fr, fg, fb, alpha = 1] = found.map(Number);
      r += fr * alpha * open_; g += fg * alpha * open_; b += fb * alpha * open_;
      open_ *= 1 - alpha;
      if (open_ < 0.02) break;
    }
    return [r, g, b].map((c) => Math.min(255, Math.round(c + 255 * open_)));
  };
  let told = '';
  let timer = null;
  const tell = () => {
    timer = null;
    if (!phone() || !document.body || document.visibilityState === 'hidden') return;
    const look = JSON.stringify({ kind: 'look', top: colorAt(1), bottom: colorAt(window.innerHeight - 2) });
    if (look !== told) phone().postMessage(look);
    told = look;
  };
  const soon = () => { if (!timer) timer = setTimeout(tell, 250); };
  const watch = () => {
    new MutationObserver(soon).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    soon();
  };
  if (document.body) watch();
  else document.addEventListener('DOMContentLoaded', watch);
  document.addEventListener('transitionend', soon, true);
  document.addEventListener('visibilitychange', soon);
  window.addEventListener('resize', soon);
  window.addEventListener('load', soon);
})();
