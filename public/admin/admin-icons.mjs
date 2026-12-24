/** Inline SVG icons (stroke style). Static markup only — never mixed with user content. */
const PATHS = {
  layers: 'M12 3 3 8l9 5 9-5-9-5ZM3 12.5l9 5 9-5M3 17l9 5 9-5',
  box: 'M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5M12 13v8',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9.5h.01',
  video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  history: 'M3.5 12a8.5 8.5 0 1 0 2.5-6M3 4v4h4M12 8v4l3 2',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3 3.9M6.5 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.2-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2',
  drag: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  desktop: 'M3 4h18v12H3zM8 20h8M12 16v4',
  tablet: 'M6 3h12v18H6zM11 17h2',
  mobile: 'M8 3h8v18H8zM11 17h2',
  upload: 'M12 15V4M7 9l5-5 5 5M4 15v5h16v-5',
  download: 'M12 4v11M7 10l5 5 5-5M4 15v5h16v-5',
  link: 'M10 13a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.7-5.7l-1.6 1.6M14 11a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.7 5.7l1.6-1.6',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7',
  external: 'M14 4h6v6M20 4l-9 9M19 14v6H4V5h6',
  pointer: 'M5 3l13 8-5.5 1.5L10 18 5 3Z',
  back: 'M15 18l-6-6 6-6',
  logout: 'M15 17l5-5-5-5M20 12H9M12 20H4V4h8',
  hash: 'M5 9h14M5 15h14M10 4 8 20M16 4l-2 16',
  refresh: 'M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5',
  send: 'M4 12l16-8-6 16-2.5-6.5L4 12Z',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3-5 0M12 7c1.5-3 5-3 5 0',
  pin: 'M12 17v5M8 3h8l-1 7 3 3H6l3-3-1-7Z',
};
const DOTTED = new Set(['drag', 'more']);

/** <span class="icon"> with the SVG; decorative (aria-hidden), labels come from the button. */
export function icon(name, className = '') {
  const span = document.createElement('span');
  span.className = className ? `icon ${className}` : 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" '
    + `stroke-width="${DOTTED.has(name) ? 3 : 1.8}" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="${PATHS[name] || PATHS.more}"/></svg>`;
  return span;
}
