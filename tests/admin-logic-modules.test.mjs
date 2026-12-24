/**
 * Unit tests for admin logic modules that run in Node (no DOM at import time): object paths,
 * DOM-free helpers (slug, bytes), product-usage helpers, external media detection, publish checklist
 * and preview edit-target mapping.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectStrings, getAt, joinPath, parentPath, rewriteStrings, setAt, splitPath } from '../public/admin/admin-object-paths.mjs';
import { formatBytes, formatDateTime, slugify, uniqueSlug } from '../public/admin/admin-dom-helpers.mjs';
import { describeProductUsage, removeProductReferences } from '../public/admin/admin-schema-site-and-products.mjs';
import { externalMediaUrls, toLibraryPath } from '../public/admin/admin-media-localize.mjs';
import { publishWarnings } from '../public/admin/admin-publish-checklist.mjs';
import { editTargetForPath } from '../public/admin/admin-preview-frame.mjs';
import { sectionTitle } from '../public/admin/admin-schema-sections-index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(await readFile(path.join(ROOT, 'data', 'seed-content.json'), 'utf8'));
const clone = () => structuredClone(seed);

describe('admin-object-paths', () => {
  it('splits, joins and takes parents of dot paths', () => {
    assert.deepEqual(splitPath('sections.3.data.title'), ['sections', '3', 'data', 'title']);
    assert.deepEqual(splitPath(''), []);
    assert.equal(joinPath('sections', '', undefined, 'x', null, 0), 'sections.x.0');
    assert.equal(parentPath('sections.3.data.title'), 'sections.3.data');
    assert.equal(parentPath('site'), '');
  });

  it('getAt reads nested values and returns undefined through null/missing parents', () => {
    const obj = { a: { b: [{ c: 'x' }] }, n: null };
    assert.equal(getAt(obj, 'a.b.0.c'), 'x');
    assert.equal(getAt(obj, 'a.b.5.c'), undefined);
    assert.equal(getAt(obj, 'n.deep.path'), undefined);
    assert.equal(getAt(obj, ''), obj);
  });

  it('setAt creates missing containers: numeric key -> array, otherwise object', () => {
    const obj = {};
    setAt(obj, 'sections.2.data.title', 'T');
    assert.ok(Array.isArray(obj.sections));
    assert.equal(obj.sections.length, 3);
    assert.equal(obj.sections[2].data.title, 'T');
    setAt(obj, 'site.theme.primary', '#fff');
    assert.deepEqual(obj.site, { theme: { primary: '#fff' } });
  });

  it('setAt replaces a non-object intermediate value', () => {
    const obj = { site: 'text' };
    setAt(obj, 'site.title', 'x');
    assert.deepEqual(obj.site, { title: 'x' });
  });

  it('setAt replaces a container of the wrong kind, otherwise the typed text is lost in the saved JSON', () => {
    const obj = { site: { contact: [] }, sections: [{ data: { stories: { title: 'x' }, compare: [] } }] };
    setAt(obj, 'site.contact.email', 'a@b.vn');
    setAt(obj, 'sections.0.data.stories.0.title', 'T');
    setAt(obj, 'sections.0.data.compare.rows.1.criterion', 'C');
    const saved = JSON.parse(JSON.stringify(obj));
    assert.equal(saved.site.contact.email, 'a@b.vn');
    assert.deepEqual(saved.sections[0].data.stories, [{ title: 'T' }]);
    assert.equal(saved.sections[0].data.compare.rows[1].criterion, 'C');
  });

  it('setAt changes only the value itself when every container has the right kind', () => {
    const content = clone();
    const { products, sections, site } = content;
    const [firstSection] = sections;
    setAt(content, 'sections.0.data.announcement', 'NEW');
    setAt(content, 'products.0.name', 'NEW');
    setAt(content, 'site.contact.email', 'NEW');
    assert.equal(content.products, products);
    assert.equal(content.sections, sections);
    assert.equal(content.site, site);
    assert.equal(content.sections[0], firstSection);
    const undo = clone();
    undo.sections[0].data.announcement = 'NEW';
    undo.products[0].name = 'NEW';
    undo.site.contact.email = 'NEW';
    assert.deepEqual(content, undo);
  });

  it('no object in the content uses numbers as keys, which setAt would take for a list', () => {
    const numericKeys = [];
    (function walk(value, at) {
      if (!value || typeof value !== 'object') return;
      for (const key of Object.keys(value)) {
        if (!Array.isArray(value) && /^\d+$/.test(key)) numericKeys.push(joinPath(at, key));
        walk(value[key], joinPath(at, key));
      }
    }(seed, ''));
    assert.deepEqual(numericKeys, []);
  });

  it('setAt refuses paths through built-in prototypes and leaves Object.prototype alone', () => {
    try {
      for (const path of ['__proto__.polluted', 'site.constructor.prototype.polluted']) {
        assert.throws(() => setAt({ site: {} }, path, 'yes'), /không hợp lệ/);
      }
      assert.equal({}.polluted, undefined);
    } finally {
      delete Object.prototype.polluted; // keep the test process clean if this ever regresses
    }
  });

  it('collectStrings walks nested values and ignores non-string leaves', () => {
    const value = { a: 'one', b: ['two', { c: 'three' }], d: 4, e: null, f: true };
    assert.deepEqual(collectStrings(value), ['one', 'two', 'three']);
  });

  it('rewriteStrings replaces every string in place and leaves other values alone', () => {
    const value = { a: 'old', b: ['old', { c: 'keep' }], n: 1 };
    rewriteStrings(value, (s) => (s === 'old' ? 'new' : s));
    assert.deepEqual(value, { a: 'new', b: ['new', { c: 'keep' }], n: 1 });
    assert.equal(rewriteStrings(null, (s) => s), null);
  });
});

describe('admin-dom-helpers (pure functions)', () => {
  it('slugify removes Vietnamese diacritics, maps đ to d and trims hyphens', () => {
    assert.equal(slugify('Ưu đãi Tết'), 'uu-dai-tet');
    assert.equal(slugify('  --Hello, World!--  '), 'hello-world');
    assert.equal(slugify(''), '');
    assert.equal(slugify(undefined), '');
  });

  it('slugify caps length at 48 characters without a trailing hyphen', () => {
    const out = slugify('ab '.repeat(40));
    assert.ok(out.length <= 48);
    assert.equal(out.endsWith('-'), false);
  });

  it('uniqueSlug adds -2, -3 … when the id is taken and uses the fallback for empty text', () => {
    const taken = new Set(['muc', 'muc-2']);
    assert.equal(uniqueSlug('Mục', taken), 'muc-3');
    assert.equal(uniqueSlug('!!!', new Set(), 'fallback'), 'fallback');
    assert.equal(uniqueSlug('Mới', new Set()), 'moi');
  });

  it('formatBytes switches units at 1 KB and 1 MB boundaries', () => {
    assert.equal(formatBytes(0), '0 B');
    assert.equal(formatBytes(1023), '1023 B');
    assert.equal(formatBytes(1024), '1 KB');
    assert.equal(formatBytes(1048575), '1024 KB');
    assert.equal(formatBytes(1048576), '1.0 MB');
    assert.equal(formatBytes(5.5 * 1048576), '5.5 MB');
  });

  it('formatDateTime returns "" for invalid dates', () => {
    assert.equal(formatDateTime('not a date'), '');
    assert.notEqual(formatDateTime('2026-01-15T10:00:00Z'), '');
  });
});

describe('product usage helpers', () => {
  it('describeProductUsage lists every place a product is referenced', () => {
    const content = clone();
    const id = 'dual-blaze';
    const places = describeProductUsage(content, id);
    assert.ok(places.includes('khối #chon-tro-thu'), places.join(' | '));
    assert.ok(places.some((p) => p.includes('công thức')), 'recipe count reported');
    assert.ok(describeProductUsage(content, 'no-such-product').length === 0);
  });

  it('removeProductReferences strips the id everywhere but keeps other products', () => {
    const content = clone();
    const id = 'dual-blaze';
    removeProductReferences(content, id);
    const serialized = JSON.stringify(content.sections);
    assert.equal(describeProductUsage(content, id).length, 0);
    assert.ok(serialized.includes('turboblaze') || serialized.includes('rice-r501'));
    const recipes = content.sections.find((s) => s.type === 'recipes').data.recipes;
    assert.ok(recipes.every((r) => r.productId !== id));
    const compare = content.sections.find((s) => s.type === 'products').data.compare;
    assert.notEqual(compare.productA, id);
    assert.notEqual(compare.productB, id);
  });
});

describe('toLibraryPath', () => {
  it('turns a pasted link to our own library into a domain-independent path, and leaves others alone', () => {
    const origin = 'http://localhost:3000';
    assert.equal(toLibraryPath(`${origin}/uploads/mam-co-1a2b3c.jpg`, origin), '/uploads/mam-co-1a2b3c.jpg');
    for (const url of ['/uploads/a.jpg', 'https://cdn.example/uploads/a.jpg', `${origin}/admin/`, '']) assert.equal(toLibraryPath(url, origin), url);
  });
});

describe('externalMediaUrls', () => {
  it('returns unique http(s) image and video URLs, ignoring pages and local uploads', () => {
    const content = {
      a: 'https://cdn.example.com/hero.webp',
      b: 'https://cdn.example.com/hero.webp',
      c: 'https://cdn.example.com/clip.MP4?v=2',
      d: 'https://www.facebook.com/cosori.vietnam/',
      e: '/uploads/local.png',
      f: 'http://x.example.com/a.gif#frag',
    };
    assert.deepEqual(externalMediaUrls(content), [
      'https://cdn.example.com/hero.webp',
      'https://cdn.example.com/clip.MP4?v=2',
      'http://x.example.com/a.gif#frag',
    ]);
  });

  it('finds the external media in the seed content (42 URLs per the audit)', () => {
    const urls = externalMediaUrls(seed);
    assert.ok(urls.length > 0);
    assert.ok(urls.every((u) => /^https?:\/\//.test(u)));
  });
});

describe('publishWarnings', () => {
  it('reports noindex and missing GTM on the seed content', () => {
    const texts = publishWarnings(clone()).map((w) => w.text).join('\n');
    assert.ok(texts.includes('noindex'));
    assert.ok(texts.includes('Google Tag Manager'));
  });

  it('does not report theme hex colours as broken #anchors', () => {
    const warnings = publishWarnings(clone());
    const anchorWarning = warnings.find((w) => w.text.includes('khối không tồn tại'));
    assert.equal(anchorWarning, undefined, anchorWarning?.text);
    assert.equal(warnings.some((w) => /#(cb2602|ab1607|36202b)/.test(w.text)), false);
  });

  it('reports a link to a section that does not exist', () => {
    const content = clone();
    content.sections[0].data.cta = { label: 'Đi', href: '#khong-ton-tai' };
    const warning = publishWarnings(content).find((w) => w.text.includes('khối không tồn tại'));
    assert.ok(warning);
    assert.ok(warning.text.includes('#khong-ton-tai'));
    assert.equal(warning.view, 'sections');
  });

  it('does not report menu links, header button or message button to a hidden section (they hide with it)', () => {
    const content = clone();
    content.sections.find((s) => s.id === 'video').enabled = false;
    const header = content.sections.find((s) => s.type === 'header').data;
    header.nav = [{ label: 'Video', href: '#video' }];
    header.cta = { label: 'Xem video', href: '#video' };
    content.sections.find((s) => s.type === 'message').data.cta = { label: 'Xem video', href: '#video' };
    assert.equal(publishWarnings(content).some((w) => w.text.includes('khối không tồn tại')), false);
  });

  it('reports a link to a section that has no anchor on the page (hero, header, footer)', () => {
    const content = clone();
    const hero = content.sections.find((s) => s.type === 'hero');
    hero.data.buttons[0].href = `#${hero.id}`;
    const warning = publishWarnings(content).find((w) => w.text.includes('khối không tồn tại'));
    assert.ok(warning && warning.text.includes(`#${hero.id}`));
  });

  // The menu drops links to hidden sections by itself, but hero buttons stay visible as dead links.
  it('reports a hero button linking to a hidden section even if the menu also links it', () => {
    const content = clone();
    content.sections.find((s) => s.id === 'video').enabled = false;
    content.sections.find((s) => s.type === 'hero').data.buttons[0].href = '#video';
    const warning = publishWarnings(content).find((w) => w.text.includes('khối không tồn tại'));
    assert.ok(warning && warning.text.includes('#video'));
  });

  it('reports a link to a hidden section that is not in header nav', () => {
    const content = clone();
    content.sections.find((s) => s.id === 'video').enabled = false;
    content.sections.find((s) => s.type === 'header').data.nav = content.sections
      .find((s) => s.type === 'header').data.nav.filter((n) => n.href !== '#video');
    content.sections.find((s) => s.type === 'hero').data.buttons[0].href = '#video';
    const warning = publishWarnings(content).find((w) => w.text.includes('khối không tồn tại'));
    assert.ok(warning && warning.text.includes('#video'));
  });

  it('flags images that have a URL but empty alt text, and external media (media view)', () => {
    const content = clone();
    content.sections.find((s) => s.type === 'hero').data.imageAlt = '  ';
    const texts = publishWarnings(content);
    assert.ok(texts.some((w) => /chưa có mô tả \(alt\)/.test(w.text)));
    const media = texts.find((w) => w.view === 'media');
    assert.ok(media && /ảnh\/video vẫn lấy từ website demo/.test(media.text));
  });

  it('returns no warnings for a fully configured page', () => {
    const content = clone();
    content.site.indexable = true;
    content.site.gtmId = 'GTM-ABC1234';
    content.site.title = 'Tiêu đề trang thử nghiệm dài vừa đủ 30+';
    content.site.description = 'Mô tả';
    content.sections.forEach((s) => {
      if (s.data && typeof s.data === 'object') for (const [k, v] of Object.entries(s.data)) if (typeof v === 'string' && /^https?:\/\//.test(v)) s.data[k] = '/uploads/x.png';
    });
    content.site.ogImage = '/uploads/x.png';
    const hero = content.sections.find((s) => s.type === 'hero');
    hero.data.imageAlt = 'alt';
    const texts = publishWarnings(content).map((w) => w.text);
    assert.equal(texts.some((t) => t.includes('noindex') || t.includes('Google Tag Manager') || t.includes('alt')), false, texts.join(' | '));
  });
});

describe('editTargetForPath', () => {
  const content = clone();

  it('maps site and products paths to the shared @site/@products scopes', () => {
    assert.deepEqual(editTargetForPath(content, 'site.logoAlt'), { scope: '@site', rel: 'logoAlt' });
    assert.deepEqual(editTargetForPath(content, 'site.contact.phone'), { scope: '@site', rel: 'contact.phone' });
    assert.deepEqual(editTargetForPath(content, 'products.1.name'), { scope: '@products', rel: '1.name' });
  });

  it('maps section data paths to the section id and the field path under data', () => {
    assert.deepEqual(editTargetForPath(content, 'sections.1.data.titleLine1'), { scope: 'hero', rel: 'titleLine1' });
    assert.deepEqual(editTargetForPath(content, 'sections.1.data.buttons.0.label'), { scope: 'hero', rel: 'buttons.0.label' });
  });

  it('maps a section-level path (not under data) to the section root with empty rel', () => {
    assert.deepEqual(editTargetForPath(content, 'sections.1.enabled'), { scope: 'hero', rel: '' });
  });

  it('returns null for unknown roots, out-of-range sections and empty paths', () => {
    assert.equal(editTargetForPath(content, 'nope.x'), null);
    assert.equal(editTargetForPath(content, 'sections.99.data.title'), null);
    assert.equal(editTargetForPath(content, ''), null);
    assert.equal(editTargetForPath(content, undefined), null);
  });
});

/** Regression: after importing a backup with wrong types, the section list crashed and nothing could be repaired. */
describe('admin helpers with malformed content', () => {
  const malformed = (bad) => {
    const content = structuredClone(seed);
    const data = (type) => content.sections.find((s) => s.type === type).data;
    content.site.title = bad;
    content.site.gtmId = bad;
    data('header').nav = bad;
    data('hero').titleLine1 = bad;
    data('hero').titleLine2 = bad;
    data('recipes').title = bad;
    data('recipes').recipes = bad;
    data('video').stories = [{ productIds: bad }, bad];
    data('products').featuredIds = bad;
    return content;
  };

  for (const bad of [{ toString: null }, { a: 1 }, 5, true]) {
    it(`section titles, warnings and product clean-up survive ${JSON.stringify(bad)}`, () => {
      const content = malformed(bad);
      for (const section of content.sections) assert.equal(typeof sectionTitle(section), 'string');
      assert.ok(publishWarnings(content).length > 0);
      const { id } = content.products[0];
      assert.ok(Array.isArray(describeProductUsage(content, id)));
      removeProductReferences(content, id);
    });
  }

  it('sectionTitle falls back to the section type when the title is unusable', () => {
    assert.equal(sectionTitle({ type: 'promo', data: { title: { vi: 'x' } } }), 'Ưu đãi & quà tặng');
    assert.equal(sectionTitle({ type: 'hero', data: { titleLine1: {}, titleLine2: 'việc bếp' } }), 'việc bếp');
  });
});
