/**
 * Unit tests: escaping and URL/colour sanitizers shared by the server renderer and the admin preview.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  asList, asText, esc, escMultiline, isExternalUrl, isSlug, jsonForScript, linkAttrs, mediaSrc, safeColor, safeUrl, telHref,
} from '../public/shared/html-escape-and-url-sanitizer.mjs';

describe('esc / escMultiline', () => {
  it('escapes all five HTML-significant characters', () => {
    assert.equal(esc(`&<>"'`), '&amp;&lt;&gt;&quot;&#39;');
  });

  it('turns null/undefined into empty text and stringifies numbers', () => {
    assert.equal(esc(null), '');
    assert.equal(esc(undefined), '');
    assert.equal(esc(42), '42');
  });

  it('neutralises markup injection in text', () => {
    const out = esc('<img src=x onerror=alert(1)>');
    assert.equal(out.includes('<'), false);
    assert.equal(out, '&lt;img src=x onerror=alert(1)&gt;');
  });

  it('keeps line breaks as <br> after escaping', () => {
    assert.equal(escMultiline('a<b\r\nc\nd'), 'a&lt;b<br>c<br>d');
  });
});

// Backups can be edited by hand: a wrong type must read as "empty", never crash or print "[object Object]".
describe('asText / asList', () => {
  it('asText keeps plain values and treats lists and objects as empty', () => {
    assert.deepEqual(['chữ', 0, 42, true].map(asText), ['chữ', '0', '42', 'true']);
    for (const bad of [null, undefined, {}, [], ['a'], { toString: null }]) assert.equal(asText(bad), '', JSON.stringify(bad));
  });

  it('every sanitizer survives an object that cannot be turned into text', () => {
    const bad = { toString: null };
    assert.equal(esc(bad), '');
    assert.equal(safeUrl(bad, '#x'), '#x');
    assert.equal(isExternalUrl(bad), false);
    assert.equal(telHref(bad), '#');
    assert.equal(safeColor(bad, '#fff'), '#fff');
    assert.equal(isSlug(bad), false);
  });

  it('asList keeps arrays and treats everything else as empty', () => {
    const list = [1, 2];
    assert.equal(asList(list), list);
    for (const bad of [null, undefined, {}, 'abc', 5, { length: 2 }]) assert.deepEqual(asList(bad), []);
  });
});

describe('safeUrl', () => {
  const blocked = [
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    ' JaVa\tScRiPt:alert(1)',
    'java\nscript:alert(1)',
    '\x01javascript:alert(1)',
    'java\u0000script:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'file:///etc/passwd',
  ];
  for (const value of blocked) {
    it(`blocks ${JSON.stringify(value)} -> fallback`, () => {
      assert.equal(safeUrl(value), '#');
      assert.equal(safeUrl(value, ''), '');
    });
  }

  it('allows http(s), mailto, tel, #anchors and relative paths', () => {
    for (const value of ['https://cosori.com.vn/a?b=1', 'http://example.com', 'mailto:a@b.co', 'tel:19006333', '#top', '/uploads/a.png', 'uploads/a.png']) {
      assert.equal(safeUrl(value), value);
    }
  });

  it('trims surrounding whitespace and uses the fallback for empty input', () => {
    assert.equal(safeUrl('  https://a.b/c  '), 'https://a.b/c');
    assert.equal(safeUrl('   '), '#');
    assert.equal(safeUrl(undefined, 'x'), 'x');
  });

  it('does not treat look-alike schemes as dangerous (no browser scheme is formed)', () => {
    // Zero-width space and fullwidth letters do not form a scheme in browsers, so they are harmless paths.
    assert.equal(safeUrl('java​script:alert(1)'), 'java​script:alert(1)');
    assert.equal(safeUrl('&#106;avascript:alert(1)'), '&#106;avascript:alert(1)');
  });

  it('documents current behaviour: protocol-relative URLs are passed through (not a script scheme)', () => {
    assert.equal(safeUrl('//evil.example/x'), '//evil.example/x');
  });
});

describe('linkAttrs / mediaSrc / isExternalUrl', () => {
  it('adds target/rel only for absolute http(s) links', () => {
    assert.equal(linkAttrs('https://x.com'), ' href="https://x.com" target="_blank" rel="noopener"');
    assert.equal(linkAttrs('#top'), ' href="#top"');
    assert.equal(linkAttrs('mailto:a@b.co'), ' href="mailto:a@b.co"');
  });

  it('replaces unsafe hrefs with "#" and never emits a javascript: attribute', () => {
    assert.equal(linkAttrs('javascript:alert(1)'), ' href="#"');
  });

  it('escapes quotes so an attribute cannot be broken out of', () => {
    const out = linkAttrs('https://x.com/"onmouseover="alert(1)');
    assert.equal(out.includes('"onmouseover'), false);
    assert.ok(out.includes('&quot;onmouseover'));
  });

  it('keeps an entity-encoded scheme inert inside the attribute', () => {
    const out = linkAttrs('&#106;avascript:alert(1)');
    assert.ok(out.includes('&amp;#106;avascript'));
  });

  it('mediaSrc returns "" for unsafe or empty values', () => {
    assert.equal(mediaSrc('javascript:x'), '');
    assert.equal(mediaSrc(''), '');
    assert.equal(mediaSrc('/uploads/a.webp'), '/uploads/a.webp');
  });

  it('isExternalUrl is case-insensitive and rejects relative/protocol-relative links', () => {
    assert.equal(isExternalUrl('HTTPS://x.y'), true);
    assert.equal(isExternalUrl('http://x.y'), true);
    assert.equal(isExternalUrl('//x.y'), false);
    assert.equal(isExternalUrl('/a'), false);
    assert.equal(isExternalUrl('mailto:a@b.c'), false);
  });
});

describe('telHref', () => {
  it('keeps digits and a leading plus only', () => {
    assert.equal(telHref('1900 633 353'), 'tel:1900633353');
    assert.equal(telHref('+84 (0)28-1234'), 'tel:+840281234');
  });

  it('returns "#" when there is no dialable digit', () => {
    assert.equal(telHref('abc'), '#');
    assert.equal(telHref(''), '#');
    assert.equal(telHref(undefined), '#');
  });

  it('never leaks markup characters into the href', () => {
    assert.equal(telHref('<script>1</script>').includes('<'), false);
  });
});

describe('safeColor', () => {
  it('accepts #rgb, #rrggbb and #rrggbbaa (case-insensitive, trimmed)', () => {
    assert.equal(safeColor('#abc', 'X'), '#abc');
    assert.equal(safeColor('#AABBCC', 'X'), '#AABBCC');
    assert.equal(safeColor('#11223344', 'X'), '#11223344');
    assert.equal(safeColor(' #cb2602 ', 'X'), '#cb2602');
  });

  it('falls back for invalid colours, CSS injection attempts and missing values', () => {
    for (const bad of ['red', '#abcd', '#abcde', '#gggggg', 'url(x)', '#fff;background:url(x)', '#fff}body{display:none', '', undefined, null]) {
      assert.equal(safeColor(bad, 'FALLBACK'), 'FALLBACK', `value ${JSON.stringify(bad)}`);
    }
  });
});

describe('isSlug', () => {
  it('accepts lowercase slugs up to 63 characters', () => {
    assert.equal(isSlug('hero'), true);
    assert.equal(isSlug('a-b-9'), true);
    assert.equal(isSlug('a'.repeat(63)), true);
    assert.equal(isSlug('a'.repeat(64)), false);
  });

  it('rejects uppercase, leading hyphen, separators, markup and empty values', () => {
    for (const bad of ['Top', '-a', 'a_b', 'a b', '<script>', '', undefined]) {
      assert.equal(isSlug(bad), false, `value ${JSON.stringify(bad)}`);
    }
  });
});

describe('jsonForScript', () => {
  const payload = {
    a: '</script><script>alert(1)</script>',
    b: 'line sep para',
    c: `quotes " and ' and \\ backslash`,
    d: [1, null, true, { nested: 'ok' }],
  };

  it('never emits "<" or raw U+2028/U+2029 (no </script> break-out)', () => {
    const out = jsonForScript(payload);
    assert.equal(out.includes('<'), false);
    assert.equal(out.includes(' '), false);
    assert.equal(out.includes(' '), false);
    assert.equal(out.includes('</script'), false);
  });

  it('round-trips through JSON.parse to the same data', () => {
    assert.deepEqual(JSON.parse(jsonForScript(payload)), payload);
  });
});
