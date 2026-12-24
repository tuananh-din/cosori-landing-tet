/** Theme → CSS variables: safe fallbacks for bad values, and tints mixed without CSS color-mix(). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { buildThemeCss, mixColors, THEME_DEFAULTS } from '../public/shared/landing-theme-css.mjs';
import { ROOT } from './support-test-env.mjs';

describe('theme', () => {
  it('uses defaults when no theme is given', () => {
    const css = buildThemeCss();
    assert.ok(css.includes(`--c-primary:${THEME_DEFAULTS.primary};`));
    assert.ok(css.includes(`--f-heading:Georgia,'Times New Roman',serif`));
  });

  it('replaces invalid colours with defaults and never emits the raw value', () => {
    const css = buildThemeCss({ primary: 'red;}body{display:none', heroBg: '#zzzzzz', text: '#123' });
    assert.ok(css.includes(`--c-primary:${THEME_DEFAULTS.primary};`));
    assert.ok(css.includes(`--c-hero:${THEME_DEFAULTS.heroBg};`));
    assert.ok(css.includes('--c-text:#123;'));
    assert.equal(css.includes('display:none'), false);
  });

  it('maps unknown font keys to the default stacks and ignores style-breaking values', () => {
    const css = buildThemeCss({ headingFont: 'nope', bodyFont: '</style><script>x</script>' });
    assert.ok(css.includes(`--f-heading:Georgia,'Times New Roman',serif`));
    assert.ok(css.includes('--f-body:Arial,Helvetica,sans-serif'));
    assert.equal(css.includes('</style>'), false);
  });

  // Regression: FONT_STACKS is a plain object, so inherited keys like "constructor" returned a function.
  it('font key "constructor" falls back to the default stack', () => {
    const css = buildThemeCss({ headingFont: 'constructor' });
    assert.equal(css.includes('function Object'), false);
    assert.ok(css.includes(`--f-heading:Georgia,'Times New Roman',serif`));
  });
});

describe('derived tints', () => {
  it('mixColors matches CSS color-mix(in srgb), including short and transparent colours', () => {
    assert.equal(mixColors('#cb2602', '#ff8040', 0.5), '#e55321');
    assert.equal(mixColors('#000', '#fff', 0.5), '#808080');
    assert.equal(mixColors('#cb2602', '#000000', 0), '#000000');
    assert.equal(mixColors('#ff000080', '#0000ff', 0.5), '#5500aac0');
    assert.equal(mixColors('#ffffff00', '#00000000', 0.5), '#00000000');
  });

  it('tints follow the chosen brand colours', () => {
    const css = buildThemeCss({ primary: '#0000ff' });
    assert.ok(css.includes(`--c-hover:${mixColors('#0000ff', '#ff8040', 0.5)};`));
    assert.ok(css.includes(`--c-promo:${mixColors('#0000ff', '#000000', 0.77)};`));
  });

  // Regression: browsers without color-mix() dropped the promo background and left white text on a white page.
  it('the stylesheet has no color-mix() and its fallback values equal the default theme', async () => {
    const sheet = await readFile(path.join(ROOT, 'public', 'assets', 'landing.css'), 'utf8');
    assert.equal(sheet.includes('color-mix('), false);
    const vars = /^:root\{(.*)\}$/.exec(buildThemeCss())[1].split(';').filter((v) => v.startsWith('--c-'));
    assert.equal(vars.length, 13);
    for (const declaration of vars) assert.ok(sheet.includes(declaration), declaration);
  });
});
