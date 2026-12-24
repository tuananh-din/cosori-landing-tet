/**
 * ".mjs" → ".js" renaming used by the static export. Checked on the real modules, in memory:
 * after renaming, every relative import must still lead to a file that the export writes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { renameImports, toJsName } from '../scripts/static-site-script-files.mjs';
import { ROOT } from './support-test-env.mjs';

describe('static site script files', () => {
  it('renames modules only', () => {
    assert.equal(toJsName('landing-interactions.mjs'), 'landing-interactions.js');
    assert.equal(toJsName('landing.css'), 'landing.css');
  });

  it('rewrites relative imports and leaves ordinary text alone', () => {
    assert.equal(renameImports("import { a } from './a.mjs';"), "import { a } from './a.js';");
    assert.equal(renameImports('import {\n  a,\n} from "../shared/a-b.mjs";'), 'import {\n  a,\n} from "../shared/a-b.js";');
    assert.equal(renameImports("import './side-effect.mjs';"), "import './side-effect.js';");
    assert.equal(renameImports("const name = 'landing-interactions.mjs';"), "const name = 'landing-interactions.mjs';");
  });

  it('every import of the exported modules still resolves', async () => {
    const exported = new Map();
    for (const area of ['assets', 'shared']) {
      for (const name of (await readdir(path.join(ROOT, 'public', area))).filter((n) => n.endsWith('.mjs'))) {
        exported.set(`${area}/${toJsName(name)}`, renameImports(await readFile(path.join(ROOT, 'public', area, name), 'utf8')));
      }
    }
    assert.ok(exported.has('assets/landing-interactions.js'));
    let imports = 0;
    for (const [file, source] of exported) {
      for (const [, target] of source.matchAll(/\bfrom\s*['"]([^'"]+)['"]/g)) {
        imports += 1;
        assert.ok(exported.has(path.posix.join(path.posix.dirname(file), target)), `${file} → ${target}`);
      }
    }
    assert.ok(imports > 10, `found only ${imports} imports`);
  });
});
