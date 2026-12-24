/**
 * Renderer tests against the real seed content (read-only). Covers markup contract (data-cms-section,
 * data-edit gating), hidden sections, GTM/robots/canonical, injection neutralisation, malformed
 * lists and per-section failure isolation (tolerant on the public page, strict before publishing).
 */
import { describe, it, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildClientData, renderLandingBody, renderLandingDocument, renderSectionById,
} from '../public/shared/landing-page-renderer.mjs';
import { isSlug } from '../public/shared/html-escape-and-url-sanitizer.mjs';
import { compareDialogHtml } from '../public/assets/landing-dialog-templates.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(await readFile(path.join(ROOT, 'data', 'seed-content.json'), 'utf8'));
const clone = () => structuredClone(seed);
const sectionOf = (content, type) => content.sections.find((s) => s.type === type);

afterEach(() => mock.restoreAll());

describe('markup contract', () => {
  it('renders every enabled seed section with a data-cms-section root', () => {
    const html = renderLandingDocument(seed);
    for (const section of seed.sections.filter((s) => s.enabled)) {
      assert.ok(html.includes(`data-cms-section="${section.id}"`), `missing root for ${section.id}`);
    }
  });

  it('emits no data-edit attributes on the public page', () => {
    assert.equal(renderLandingDocument(seed).includes('data-edit'), false);
  });

  it('emits data-edit attributes only when editable:true (admin preview)', () => {
    const body = renderLandingBody(seed, { editable: true });
    assert.ok(body.includes('data-edit="hero|titleLine1"'));
    assert.ok(body.includes('data-edit="@site|contact.buttonLabel"'));
    assert.match(body, /data-edit="@products\|\d+\.name"/);
  });

  it('renderSectionById returns one section, "" for unknown ids and "" for disabled sections', () => {
    const hero = renderSectionById(seed, 'hero');
    assert.ok(hero.startsWith('<div class="hero"'));
    assert.ok(hero.includes('data-cms-section="hero"'));
    assert.equal(renderSectionById(seed, 'does-not-exist'), '');

    const disabled = clone();
    sectionOf(disabled, 'hero').enabled = false;
    assert.equal(renderSectionById(disabled, 'hero'), '');
  });

  it('renders on a minimal document without throwing', () => {
    const html = renderLandingDocument({ site: {}, products: [], sections: [] });
    assert.ok(html.includes('<main id="top"></main>'));
  });
});

describe('hidden sections', () => {
  it('does not render a disabled section', () => {
    const content = clone();
    content.sections.find((s) => s.id === 'video').enabled = false;
    const html = renderLandingDocument(content);
    assert.equal(html.includes('data-cms-section="video"'), false);
    assert.equal(html.includes('<section id="video"'), false);
  });

  it('header nav drops links that point at a hidden section, keeps the rest', () => {
    const content = clone();
    const header = sectionOf(content, 'header');
    const navAnchors = header.data.nav.map((n) => n.href).filter((href) => href.startsWith('#') && content.sections.some((s) => s.id === href.slice(1)));
    assert.ok(navAnchors.length >= 2, 'seed should have nav links to sections');
    const hiddenHref = navAnchors[0];
    content.sections.find((s) => s.id === hiddenHref.slice(1)).enabled = false;

    const navHtml = renderLandingBody(content).match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0];
    assert.equal(navHtml.includes(`href="${hiddenHref}"`), false, 'hidden target must not appear in nav');
    assert.ok(navHtml.includes(`href="${navAnchors[1]}"`), 'visible targets stay in nav');
  });

  it('builds client data without recipes/compare when those sections are hidden', () => {
    const content = clone();
    sectionOf(content, 'recipes').enabled = false;
    const data = buildClientData(content);
    assert.equal(data.recipes, null);
    assert.equal(data.recipesAnchor, null);
    sectionOf(content, 'products').data.compare.enabled = false;
    assert.equal(buildClientData(content).compare, null);
  });
});

describe('GTM, robots, canonical and meta', () => {
  it('omits GTM snippets when gtmId is empty (seed default)', () => {
    assert.equal(renderLandingDocument(seed).includes('googletagmanager'), false);
  });

  for (const id of ['GTM-ABC1234', 'GTM-XY12', 'GTM-A1B2C3D4E5F6']) {
    it(`injects head script and noscript for valid id ${id}`, () => {
      const content = clone();
      content.site.gtmId = id;
      const html = renderLandingDocument(content);
      assert.ok(html.includes(`googletagmanager.com/gtm.js?id=`));
      assert.ok(html.includes(`'${id}');`));
      assert.ok(html.includes(`googletagmanager.com/ns.html?id=${id}`));
    });
  }

  for (const id of ['GTM-abc1234', 'GTM-123', 'GTM-ABC1234\';alert(1);//', 'G TM-ABC1234', '<script>x</script>']) {
    it(`rejects invalid GTM id ${JSON.stringify(id)} (nothing injected)`, () => {
      const content = clone();
      content.site.gtmId = id;
      const html = renderLandingDocument(content);
      assert.equal(html.includes('googletagmanager'), false);
      assert.equal(html.includes("alert(1);//"), false);
    });
  }

  it('sets robots noindex,nofollow by default and index,follow when indexable', () => {
    assert.ok(renderLandingDocument(seed).includes('<meta name="robots" content="noindex,nofollow">'));
    const content = clone();
    content.site.indexable = true;
    assert.ok(renderLandingDocument(content).includes('<meta name="robots" content="index,follow">'));
  });

  it('makes og:image absolute against the canonical URL', () => {
    const content = clone();
    content.site.canonicalUrl = 'https://cosori.com.vn/tet';
    content.site.ogImage = '/uploads/og.png';
    const html = renderLandingDocument(content);
    assert.ok(html.includes('<meta property="og:image" content="https://cosori.com.vn/uploads/og.png">'));
    assert.ok(html.includes('<link rel="canonical" href="https://cosori.com.vn/tet">'));
  });

  it('finds the share image of a static export in a sub-folder, with or without a slash at the end of the canonical URL', () => {
    const content = structuredClone(seed);
    content.site.ogImage = 'uploads/og.png'; // the export makes upload addresses relative
    const expected = '<meta property="og:image" content="https://cosori.com.vn/tet-2.7/uploads/og.png">';
    for (const page of ['tet-2.7', 'tet-2.7/', 'tet-2.7/index.html', 'tet-2.7?ref=a']) {
      content.site.canonicalUrl = `https://cosori.com.vn/${page}`;
      assert.ok(renderLandingDocument(content).includes(expected), page);
    }
    content.site.canonicalUrl = 'https://cosori.com.vn';
    assert.ok(renderLandingDocument(content).includes('content="https://cosori.com.vn/uploads/og.png"'));
  });

  it('drops an unsafe canonical URL', () => {
    const content = clone();
    content.site.canonicalUrl = 'javascript:alert(1)';
    const html = renderLandingDocument(content);
    assert.equal(html.includes('rel="canonical"'), false);
    assert.equal(html.includes('javascript:'), false);
  });

  // Regression: the renderer checked the raw favicon value but emitted the sanitized one, so an unsafe URL
  // produces an empty <link rel="icon" href=""> (browser re-requests the page URL as the icon).
  it('unsafe favicon URL emits no icon link', () => {
    const content = clone();
    content.site.favicon = 'javascript:alert(1)';
    const html = renderLandingDocument(content);
    assert.equal(html.includes('rel="icon"'), false);
    assert.equal(html.includes('javascript:'), false);
  });
});

describe('injection neutralisation', () => {
  it('escapes title and description text', () => {
    const content = clone();
    content.site.title = '<img src=x onerror=alert(1)>';
    content.site.description = '"><script>alert(2)</script>';
    const html = renderLandingDocument(content);
    assert.ok(html.includes('<title>&lt;img src=x onerror=alert(1)&gt;</title>'));
    assert.equal(html.includes('<img src=x'), false);
    assert.equal(html.includes('<script>alert(2)</script>'), false);
  });

  it('escapes the document language attribute', () => {
    const content = clone();
    content.site.lang = '"><script>alert(3)</script>';
    assert.ok(renderLandingDocument(content).includes('<html lang="&quot;&gt;&lt;script&gt;alert(3)&lt;/script&gt;">'));
  });

  it('escapes image alt text', () => {
    const content = clone();
    const hero = sectionOf(content, 'hero');
    hero.data.image = 'https://cdn.example.com/hero.jpg';
    hero.data.imageAlt = '"><script>alert(4)</script>';
    const html = renderLandingDocument(content);
    assert.ok(html.includes('alt="&quot;&gt;&lt;script&gt;alert(4)&lt;/script&gt;"'));
    assert.equal(html.includes('<script>alert(4)'), false);
  });

  it('drops hero image and CTA links with javascript: URLs', () => {
    const content = clone();
    const hero = sectionOf(content, 'hero');
    hero.data.image = 'javascript:alert(5)';
    hero.data.buttons[0].href = 'javascript:alert(5)';
    const html = renderSectionById(content, 'hero');
    assert.equal(html.includes('class="hero-image"'), false);
    assert.equal(html.includes('javascript:'), false);
    assert.ok(html.includes('href="#"'));
  });

  it('keeps a "</script>" in product names from breaking the JSON island', () => {
    const content = clone();
    content.products[0].name = '</script><script>alert(6)</script>';
    const html = renderLandingDocument(content);
    assert.equal(html.includes('</script><script>alert(6)'), false);
    const island = /<script type="application\/json" id="landing_data">([\s\S]*?)<\/script>/.exec(html)[1];
    assert.equal(JSON.parse(island).products[0].name, '</script><script>alert(6)</script>');
  });

  it('client JSON island round-trips the buildClientData output', () => {
    const html = renderLandingDocument(seed);
    const island = /<script type="application\/json" id="landing_data">([\s\S]*?)<\/script>/.exec(html)[1];
    assert.deepEqual(JSON.parse(island), JSON.parse(JSON.stringify(buildClientData(seed))));
  });
});

describe('promo gift icons', () => {
  it('renders the built-in SVG for a known icon key', () => {
    const content = clone();
    sectionOf(content, 'promo').data.gifts[0].icon = 'scale';
    assert.ok(renderLandingBody(content).includes('<svg viewBox="0 0 150 130"'));
  });

  // Regression: GIFT_ICONS is a plain object; icon "constructor" rendered Object's source text on the page.
  it('icon key "constructor" renders nothing', () => {
    const content = clone();
    const gift = sectionOf(content, 'promo').data.gifts[0];
    gift.icon = 'constructor';
    gift.image = '';
    const html = renderLandingBody(content);
    assert.equal(html.includes('function Object'), false);
  });
});

describe('section failure isolation', () => {
  it('replaces a throwing section with a comment and keeps the rest of the page', () => {
    const errorSpy = mock.method(console, 'error', () => {});
    const content = clone();
    const hero = sectionOf(content, 'hero');
    hero.data = { get titleLine1() { throw new Error('boom'); } };

    const html = renderLandingDocument(content);
    assert.ok(html.includes('<!-- section hero failed to render -->'));
    assert.equal(errorSpy.mock.callCount(), 1);
    assert.ok(String(errorSpy.mock.calls[0].arguments[0]).includes('hero'));
    assert.ok(html.includes('data-cms-section="header"'), 'header still rendered');
    assert.ok(html.includes('data-cms-section="footer"'), 'footer still rendered');
    assert.ok(html.includes('data-cms-section="cong-thuc"'), 'later sections still rendered');
  });
});

describe('malformed lists (hand-edited backups)', () => {
  it('buildClientData and the page treat a wrong-typed list as empty', () => {
    for (const bad of [{}, 'text', 5, null, true]) {
      const content = clone();
      sectionOf(content, 'video').data.stories = bad;
      sectionOf(content, 'recipes').data.recipes = bad;
      sectionOf(content, 'recipes').data.groups = bad;
      sectionOf(content, 'products').data.featuredIds = bad;
      sectionOf(content, 'header').data.nav = bad;
      const data = buildClientData(content);
      assert.deepEqual(data.stories.items, [], JSON.stringify(bad));
      assert.deepEqual(data.recipes.items, [], JSON.stringify(bad));
      assert.ok(renderLandingDocument(content, { strict: true }).includes('data-cms-section="footer"'), JSON.stringify(bad));
    }
  });

  it('recipe tabs leave out groups without a name or id: they would be empty buttons', () => {
    const tabsOf = (content) => renderLandingDocument(content).match(/<div class="recipe-tabs".*?<\/div>/s)[0].match(/<button/g).length;
    const content = clone();
    const { groups } = sectionOf(content, 'recipes').data;
    assert.equal(tabsOf(content), groups.length + 1, 'every group plus "Tất cả"');
    groups.push(null, { id: 'khong-ten', label: '' }, { label: 'Không có id' }, { id: 'sai-kieu', label: { a: 1 } });
    assert.equal(tabsOf(content), groups.length - 4 + 1);
  });

  it('the compare dialog survives rows and products of the wrong type', () => {
    assert.ok(compareDialogHtml({ products: {}, compare: { title: 'So sánh', rows: { a: 1 } } }).includes('<h3>So sánh</h3>'));
  });
});

describe('embedded data', () => {
  it('uses ids that no section can take, so a section named like it cannot break the page', () => {
    const html = renderLandingDocument(seed);
    for (const id of ['landing_data', 'theme_vars']) {
      assert.ok(html.includes(`id="${id}"`), id);
      assert.equal(isSlug(id), false, `${id} must not be a valid section id`);
    }
  });
});

describe('strict rendering (check before publishing)', () => {
  it('throws with the id of the broken section, but ignores it while hidden', () => {
    const content = clone();
    const hero = sectionOf(content, 'hero');
    hero.data = { get titleLine1() { throw new Error('boom'); } };
    assert.throws(() => renderLandingDocument(content, { strict: true }), (err) => err.sectionId === hero.id);
    hero.enabled = false;
    assert.ok(renderLandingDocument(content, { strict: true }).startsWith('<!doctype html>'));
  });
});
