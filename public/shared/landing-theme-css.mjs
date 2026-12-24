/**
 * Brand theme → CSS custom properties. Colours are validated and fonts map to safe stacks.
 * Derived tints are mixed here, not with CSS color-mix(): iPhones before iOS 16.2 do not know it
 * and would drop the whole declaration (e.g. white promo text left on a white page).
 */
import { pickOwn, safeColor } from './html-escape-and-url-sanitizer.mjs';

export const THEME_DEFAULTS = {
  primary: '#cb2602', heroBg: '#ab1607', heading: '#9e210e', text: '#36202b', background: '#fffbf5',
  cream: '#f9e8cf', accent: '#ffd59e', videoBg: '#2c362b', footerBg: '#2c1c28',
  headingFont: 'georgia', bodyFont: 'arial',
};

export const FONT_STACKS = {
  georgia: "Georgia,'Times New Roman',serif",
  times: "'Times New Roman',Times,serif",
  arial: 'Arial,Helvetica,sans-serif',
  system: "system-ui,-apple-system,'Segoe UI',Roboto,sans-serif",
  verdana: 'Verdana,Geneva,sans-serif',
};

/** "#rgb", "#rrggbb" or "#rrggbbaa" → [r, g, b, alpha], each from 0 to 1. */
function channels(hex) {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits;
  return full.padEnd(8, 'f').match(/../g).map((pair) => parseInt(pair, 16) / 255);
}

/** Same result as `color-mix(in srgb, a <share>, b)`; `share` goes from 0 to 1. */
export function mixColors(a, b, share) {
  const [x, y] = [channels(a), channels(b)];
  const alpha = x[3] * share + y[3] * (1 - share);
  const rgb = [0, 1, 2].map((i) => (x[i] * x[3] * share + y[i] * y[3] * (1 - share)) / (alpha || 1));
  const hex = [...rgb, alpha].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  return `#${hex.replace(/ff$/, '')}`; // drop the alpha pair when opaque
}

export function buildThemeCss(theme = {}) {
  const t = { ...THEME_DEFAULTS, ...(theme || {}) };
  const color = (key) => safeColor(t[key], THEME_DEFAULTS[key]);
  const font = (key) => pickOwn(FONT_STACKS, t[key]) || FONT_STACKS[THEME_DEFAULTS[key]];
  const vars = {
    '--c-primary': color('primary'),
    '--c-hero': color('heroBg'),
    '--c-heading': color('heading'),
    '--c-text': color('text'),
    '--c-bg': color('background'),
    '--c-cream': color('cream'),
    '--c-accent': color('accent'),
    '--c-video': color('videoBg'),
    '--c-footer': color('footerBg'),
    '--c-hover': mixColors(color('primary'), '#ff8040', 0.5),
    '--c-sand': mixColors(color('cream'), color('background'), 0.6),
    '--c-trust': mixColors(color('primary'), '#3a1208', 0.6),
    '--c-promo': mixColors(color('primary'), '#000000', 0.77),
    '--f-heading': font('headingFont'),
    '--f-body': font('bodyFont'),
  };
  return `:root{${Object.entries(vars).map(([name, value]) => `${name}:${value}`).join(';')}}`;
}
