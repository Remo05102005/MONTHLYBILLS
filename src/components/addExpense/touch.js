/** Small helpers for a phone: vibration and the on-screen keyboard. */

export const haptic = (ms = 8) => {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {
    // Haptics are a nicety only.
  }
};

export const blurActive = () => {
  const el = document.activeElement;
  if (el && el !== document.body && el.blur) el.blur();
};

// Tapping anywhere that is not a text field closes the keyboard (runs after the tapped
// control's own handler, so layout changes cannot swallow that tap).
export const closeKeyboardOnTap = (e) => {
  const active = document.activeElement;
  if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA')) return;
  if (e.target.closest && e.target.closest('input, textarea, .MuiInputBase-root, [data-keep-keyboard]')) return;
  active.blur();
};
