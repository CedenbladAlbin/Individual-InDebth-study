let count = 0;
let before = '';

/**
 * Stop the page behind a dialog from scrolling. Returns the function that releases it.
 * Dialogs can stack or replace each other, so only the first locks and only the last unlocks.
 */
export function lockScroll(): () => void {
  if (count++ === 0) {
    before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  return () => {
    if (--count === 0) document.body.style.overflow = before;
  };
}
