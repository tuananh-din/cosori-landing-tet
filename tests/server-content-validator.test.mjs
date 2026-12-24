/**
 * Unit tests: structural validation of landing content (server/content-validator.mjs).
 * This module does not import server config, so no env setup is needed.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateContent } from '../server/content-validator.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(await readFile(path.join(ROOT, 'data', 'seed-content.json'), 'utf8'));
const clone = () => structuredClone(seed);

function expect422(content, messagePart) {
  assert.throws(() => validateContent(content), (err) => {
    assert.equal(err.status, 422, 'HTTP status');
    assert.match(err.message, /^Nội dung không hợp lệ: /);
    if (messagePart) assert.ok(err.message.includes(messagePart), `"${err.message}" should include "${messagePart}"`);
    return true;
  });
}

describe('validateContent', () => {
  it('accepts the seed content', () => {
    assert.equal(validateContent(seed), true);
  });

  it('accepts several "block" sections (only built-in types are limited to one)', () => {
    const content = clone();
    const block = { id: 'block-a', type: 'block', enabled: true, data: {} };
    content.sections.push({ ...block, id: 'block-a' }, { ...block, id: 'block-b' });
    assert.equal(validateContent(content), true);
  });

  it('rejects non-object top-level data and missing site/products/sections', () => {
    expect422(null, 'object JSON');
    expect422([], 'object JSON');
    expect422({ ...clone(), site: undefined }, 'site');
    expect422({ ...clone(), products: 'nope' }, 'products');
    expect422({ ...clone(), sections: [] }, 'sections');
    expect422({ ...clone(), sections: undefined }, 'sections');
  });

  it('rejects a section that is not an object', () => {
    const content = clone();
    content.sections[0] = null;
    expect422(content, 'khối #1');
  });

  it('rejects duplicate section ids', () => {
    const content = clone();
    content.sections[1].id = content.sections[0].id;
    expect422(content, 'trùng id khối');
  });

  it('rejects the reserved section id "top"', () => {
    const content = clone();
    content.sections[1].id = 'top';
    expect422(content, '"top"');
  });

  for (const bad of ['Bad Id', '-leading', 'under_score', 'UPPER', 'a'.repeat(64), '', '<script>']) {
    it(`rejects malformed section id ${JSON.stringify(bad)}`, () => {
      const content = clone();
      content.sections[1].id = bad;
      expect422(content, 'không hợp lệ');
    });
  }

  // Regression: String(undefined) === "undefined" and String(null) === "null" both match the slug regex,
  // so a section saved without an id passes validation and renders with an empty data-cms-section.
  it('rejects a section with a missing or null id', () => {
    for (const bad of [undefined, null]) {
      const content = clone();
      delete content.sections[1].id;
      if (bad === null) content.sections[1].id = null;
      expect422(content, 'không hợp lệ');
    }
  });

  it('accepts a 63-character slug id (boundary)', () => {
    const content = clone();
    content.sections[1].id = 'a'.repeat(63);
    assert.equal(validateContent(content), true);
  });

  it('rejects an unknown section type', () => {
    const content = clone();
    content.sections[1].type = 'carousel';
    expect422(content, 'không được hỗ trợ');
  });

  it('rejects a second hero section', () => {
    const content = clone();
    const hero = content.sections.find((s) => s.type === 'hero');
    content.sections.push({ ...structuredClone(hero), id: 'hero-2' });
    expect422(content, 'chỉ được có một khối loại "hero"');
  });

  for (const bad of ['yes', 1, 0, null, undefined, 'true']) {
    it(`rejects non-boolean enabled flag ${JSON.stringify(bad)}`, () => {
      const content = clone();
      content.sections[1].enabled = bad;
      expect422(content, 'ẩn/hiện');
    });
  }

  it('rejects a section without a data object (missing, null, array, string)', () => {
    for (const bad of [undefined, null, [], 'text']) {
      const content = clone();
      content.sections[1].data = bad;
      expect422(content, 'thiếu dữ liệu');
    }
  });

  it('rejects duplicate or malformed product ids', () => {
    const dup = clone();
    dup.products.push({ ...structuredClone(dup.products[0]) });
    expect422(dup, 'trùng id sản phẩm');

    const bad = clone();
    bad.products[0].id = 'Not A Slug';
    expect422(bad, 'id không hợp lệ');
  });

  // Regression: same String(undefined) coercion as sections.
  it('rejects a product with a missing id', () => {
    const content = clone();
    delete content.products[0].id;
    expect422(content, 'id không hợp lệ');
  });

  it('does not validate free-form field values (renderer escapes them instead)', () => {
    const content = clone();
    content.site.title = '<script>alert(1)</script>';
    assert.equal(validateContent(content), true);
  });
});
