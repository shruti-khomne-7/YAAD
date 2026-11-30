/*
 * Yaad icons: every icon in the app, drawn here as inline SVG. No icon library,
 * no CDN, so it works offline and in Docker.
 *
 * 24px stroke icons, stroke-width 1.75, stroke="currentColor", fill="none",
 * round caps and joins, so the colour comes from CSS. Icons are decorative
 * (aria-hidden); every icon button carries its own aria-label from js/i18n.js.
 */
(function (root) {
  'use strict';

  const PATHS = {
    // rounded capsule with a stand and a base
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/><path d="M8.5 21h7"/>',
    // speaker body with two curved sound waves
    speaker: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    // a simple tick
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    // an X
    close: '<path d="M6.5 6.5l11 11"/><path d="M17.5 6.5l-11 11"/>',
    // lid, body, two vertical lines
    trash: '<path d="M4.5 7h15"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10.5 11v5.5"/><path d="M13.5 11v5.5"/>',
    // diagonal pencil with a tip
    pencil: '<path d="M15.5 4.5l4 4L9 19l-5 1 1-5L15.5 4.5z"/><path d="M13.5 6.5l4 4"/>',
    // circle with one vertical and one horizontal ellipse
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><ellipse cx="12" cy="12" rx="9" ry="4"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16"/><path d="M9 3.5v4"/><path d="M15 3.5v4"/>',
    repeat: '<path d="M16.5 3.5l3 3-3 3"/><path d="M4.5 11.5v-1a4 4 0 0 1 4-4h11"/><path d="M7.5 20.5l-3-3 3-3"/><path d="M19.5 12.5v1a4 4 0 0 1-4 4h-11"/>',
    send: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    // postpone: a small right arrow
    forward: '<path d="M6 12h11"/><path d="M13 7.5l4.5 4.5-4.5 4.5"/>',
    half: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16V4z" fill="currentColor"/>',
    list: '<path d="M9 6.5h11"/><path d="M9 12h11"/><path d="M9 17.5h11"/><path d="M4.5 6.5h.01"/><path d="M4.5 12h.01"/><path d="M4.5 17.5h.01"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .9-1 1.6v.3"/><path d="M12 17h.01"/>',
    alert: '<path d="M12 4.5l8.5 15h-17L12 4.5z"/><path d="M12 10v4"/><path d="M12 17h.01"/>'
  };

  // <svg> markup for an icon. `size` in px (default 24), extra class optional.
  function svg(name, size, cls) {
    const d = PATHS[name];
    if (!d) return '';
    const s = size || 24;
    return '<svg class="icon icon-' + name + (cls ? ' ' + cls : '') + '" width="' + s + '" height="' + s +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"' +
      ' stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>';
  }

  // The Yaad logo: a dusty-rose disc with a white microphone. Colours come from CSS
  // (.logo-disc / .logo-mark), so the mark follows the palette.
  function logo(size) {
    const s = size || 32;
    return '<svg class="logo-svg" width="' + s + '" height="' + s + '" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      '<circle class="logo-disc" cx="24" cy="24" r="23"/>' +
      '<g class="logo-mark" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="19" y="10" width="10" height="17" rx="5"/><path d="M14.5 23a9.5 9.5 0 0 0 19 0"/><path d="M24 32.5v5"/><path d="M19.5 37.5h9"/>' +
      '</g></svg>';
  }

  // Fill every element marked <… data-icon="name" data-icon-size="28"> with its icon,
  // and every <… data-logo="48"> with the logo.
  function hydrate(scope) {
    const doc = scope || root.document;
    doc.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = svg(el.dataset.icon, Number(el.dataset.iconSize) || 24);
    });
    doc.querySelectorAll('[data-logo]').forEach((el) => { el.innerHTML = logo(Number(el.dataset.logo) || 32); });
  }

  const api = { svg, logo, hydrate, names: Object.keys(PATHS) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.YaadIcons = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
