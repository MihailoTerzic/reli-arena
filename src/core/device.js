// phone / tablet?
export const IS_TOUCH = typeof window !== 'undefined' &&
  !!(window.matchMedia?.('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && window.matchMedia?.('(hover: none)').matches));
