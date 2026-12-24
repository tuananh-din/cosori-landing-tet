/**
 * Robustness: a hand-edited backup can hold any type in any field. Each field of the seed content is
 * replaced in turn by wrong types; the page, the dialogs and the admin helpers must neither crash
 * nor print "[object Object]".
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  compareDialogHtml, contactDialogHtml, recipeDialogHtml, storyDialogHtml, storyProductsDialogHtml,
} from '../public/assets/landing-dialog-templates.mjs';
import { externalMediaUrls } from '../public/admin/admin-media-localize.mjs';
import { setAt } from '../public/admin/admin-object-paths.mjs';
import { publishWarnings } from '../public/admin/admin-publish-checklist.mjs';
import { sectionTitle } from '../public/admin/admin-schema-sections-index.mjs';
import { findContentProblem } from '../public/shared/landing-content-rules.mjs';
import { buildClientData, renderLandingBody, renderLandingDocument } from '../public/shared/landing-page-renderer.mjs';

const seed = JSON.parse(await readFile(new URL('../data/seed-content.json', import.meta.url), 'utf8'));

function listPaths(value, prefix = '') {
  if (value === null || typeof value !== 'object') return [];
  return Object.keys(value).flatMap((key) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return [path, ...listPaths(value[key], path)];
  });
}

/** Everything a visitor or the admin builds from the content, as one string. */
function buildEverything(content) {
  const data = JSON.parse(JSON.stringify(buildClientData(content)));
  const perItem = [0, 1, 2].flatMap((i) => [recipeDialogHtml(data, i), storyDialogHtml(data, i), storyProductsDialogHtml(data, i)]);
  publishWarnings(content);
  externalMediaUrls(content);
  return [
    renderLandingDocument(content, { strict: true }), renderLandingBody(content, { editable: true, strict: true }),
    ...perItem, compareDialogHtml(data), contactDialogHtml(data), ...content.sections.map(sectionTitle),
  ].join('\n');
}

describe('malformed content', () => {
  const paths = listPaths(seed);
  const wrongValues = [null, {}, [], 5, true, { toString: null }, [null], [{ toString: null }]];

  for (const wrong of wrongValues) {
    it(`every field survives ${JSON.stringify(wrong)}`, () => {
      const problems = [];
      let checked = 0;
      for (const path of paths) {
        const content = structuredClone(seed);
        setAt(content, path, structuredClone(wrong));
        if (findContentProblem(content)) continue; // refused before it is ever saved
        checked += 1;
        try {
          if (buildEverything(content).includes('[object Object]')) problems.push(`${path}: prints [object Object]`);
        } catch (err) {
          problems.push(`${path}: ${err.message}`);
        }
      }
      assert.ok(checked > 200, `only ${checked} fields were checked`);
      assert.deepEqual(problems, []);
    });
  }

  it('the content rules themselves answer with a message instead of crashing', () => {
    const bad = { toString: null };
    for (const [path, value] of [['sections.1.id', bad], ['sections.1.type', bad], ['products.0.id', bad], ['sections.1', bad], ['products.0', bad]]) {
      const content = structuredClone(seed);
      setAt(content, path, value);
      assert.ok(findContentProblem(content).length > 0, path);
    }
  });
});
