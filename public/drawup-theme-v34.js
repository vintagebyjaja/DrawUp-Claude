/* DrawUp themes v34: two looks for the redesigned pages.
 *   navy  : navy blue with Carolina blue and teal (default)
 *   light : white, peach and teal, black for text and linework
 * Sets <html data-du-theme>, remembers the choice on this device, and fires a "drawup:theme" event.
 * Any element with [data-du-theme-toggle] switches it. window.DrawUpTheme { get(), set(name), toggle() }. */
(function () {
  'use strict';
  if (window.DrawUpTheme) return;
  const KEY = 'du-theme-v34', NAMES = { navy: 'Navy', light: 'Light' };
  const html = document.documentElement;
  const get = () => (html.dataset.duTheme === 'light' ? 'light' : 'navy');
  function label() { document.querySelectorAll('[data-du-theme-toggle]').forEach(b => { const next = get() === 'navy' ? 'light' : 'navy'; const l = b.querySelector('.du-theme-lbl'); if (l && l.textContent !== NAMES[next]) l.textContent = NAMES[next]; const a = 'Switch to the ' + NAMES[next].toLowerCase() + ' theme'; if (b.getAttribute('aria-label') !== a) b.setAttribute('aria-label', a); }); }
  function set(name) {
    name = name === 'light' ? 'light' : 'navy';
    html.dataset.duTheme = name; try { localStorage.setItem(KEY, name); } catch (_e) { /* private mode */ }
    label(); document.dispatchEvent(new CustomEvent('drawup:theme', { detail: { theme: name } }));
  }
  let saved = 'navy'; try { saved = localStorage.getItem(KEY) || 'navy'; } catch (_e) { /* default */ }
  html.dataset.duTheme = saved === 'light' ? 'light' : 'navy';
  document.addEventListener('click', e => { if (e.target.closest('[data-du-theme-toggle]')) { e.preventDefault(); set(get() === 'navy' ? 'light' : 'navy'); } });
  // New toggles appear as pages render; label them once, cheaply.
  let lt = 0; new MutationObserver(() => { if (!lt) lt = requestAnimationFrame(() => { lt = 0; label(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  window.DrawUpTheme = { get, set, toggle: () => set(get() === 'navy' ? 'light' : 'navy') };
})();
