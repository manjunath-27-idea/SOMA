const PUTER_SRC = 'https://js.puter.com/v2/';

let puterPromise = null;

/**
 * Load Puter.js on demand instead of blocking initial page load.
 * Safe to call more than once; resolves with window.puter.
 */
export function loadPuter() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.puter) return Promise.resolve(window.puter);

  if (!puterPromise) {
    puterPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-soma-puter]');
      const script = existing || document.createElement('script');
      let settled = false;

      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        fn(value);
      };

      script.addEventListener('load', () => {
        if (window.puter) finish(resolve, window.puter);
        else finish(reject, new Error('Puter.js loaded but window.puter is unavailable.'));
      }, { once: true });
      script.addEventListener('error', () => {
        puterPromise = null;
        script.remove();
        finish(reject, new Error('Could not load Puter.js. Check your connection and try again.'));
      }, { once: true });

      if (!existing) {
        script.src = PUTER_SRC;
        script.async = true;
        script.dataset.somaPuter = 'true';
        document.head.appendChild(script);
      }
    });
  }

  return puterPromise;
}
