import { useState, useEffect } from 'react';

// Height of the area not covered by the on-screen keyboard. Android Chrome keeps the
// layout viewport the same height when the keyboard opens, so the sheet must size
// itself from the visual viewport to stay fully visible above the keyboard.
const useVisibleHeight = (active) => {
  const [height, setHeight] = useState(() => window.innerHeight);
  // If Chrome still pans the visible area up (offsetTop > 0), the sheet follows it.
  const [top, setTop] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const vv = window.visualViewport;

    // Ask Chrome to shrink the page for the keyboard instead of panning it upward, which is
    // what made the sheet jump up and settle back down. Only while the sheet is open, so the
    // rest of the app keeps its normal keyboard behaviour.
    const meta = document.querySelector('meta[name="viewport"]');
    const originalContent = meta ? meta.getAttribute('content') : null;
    if (meta && originalContent && originalContent.indexOf('interactive-widget') === -1) {
      meta.setAttribute('content', originalContent + ', interactive-widget=resizes-content');
    }

    let frame = null;
    const read = () => {
      setHeight(vv ? vv.height : window.innerHeight);
      setTop(vv ? vv.offsetTop : 0);
    };
    // One update per frame, so a burst of resize/scroll events never causes a wobble.
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    read();
    if (vv) {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    }
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      if (vv) {
        vv.removeEventListener('resize', update);
        vv.removeEventListener('scroll', update);
      }
      window.removeEventListener('resize', update);
      if (meta && originalContent !== null) meta.setAttribute('content', originalContent);
    };
  }, [active]);
  return { height, top };
};

export default useVisibleHeight;
