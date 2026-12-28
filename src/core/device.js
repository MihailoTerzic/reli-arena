// Prepoznavanje ekrana na dodir (telefon/tablet) - koristi se na vise mesta
export const IS_TOUCH = typeof window !== 'undefined' &&
  !!(window.matchMedia?.('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && window.matchMedia?.('(hover: none)').matches));
