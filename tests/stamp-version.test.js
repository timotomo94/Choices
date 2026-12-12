import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { stampImports, stampPage, stampServiceWorker } from '../scripts/stamp-version.mjs';

test('stampPage versions the stylesheet, config and app script, and nothing else', () => {
  const html = readFileSync('index.html', 'utf8');
  const out = stampPage(html, 'abc123');
  assert.match(out, /<link rel="stylesheet" href="styles\.css\?v=abc123">/);
  assert.match(out, /<script src="config\.js\?v=abc123"><\/script>/);
  assert.match(out, /<script type="module" src="src\/app\.js\?v=abc123"><\/script>/);
  // Fonts are preloaded under the same address the stylesheet uses, so they stay as they are.
  assert.match(out, /href="fonts\/caprasimo-latin-400-normal\.woff2"/);
  assert.equal(out.replace(/\?v=abc123/g, ''), html);
});

test('stampPage fails loudly when the page no longer matches', () => {
  assert.throws(() => stampPage('<link rel="stylesheet" href="main.css">', 'v1'), /Expected 3 files/);
});

test('stampImports versions every import in every script', () => {
  for (const file of readdirSync('src').filter((f) => f.endsWith('.js'))) {
    const js = readFileSync(`src/${file}`, 'utf8');
    const out = stampImports(js, 'v9');
    const imports = js.match(/\bfrom '\.\/[\w-]+\.js'/g) ?? [];
    assert.equal((out.match(/\bfrom '\.\/[\w-]+\.js\?v=v9'/g) ?? []).length, imports.length, file);
  }
  assert.equal(stampImports("import { a } from './a.js';\nconst x = 1;", 'v2'), "import { a } from './a.js?v=v2';\nconst x = 1;");
  assert.throws(() => stampImports('import { a } from "./a.js";', 'v2'), /without a version/);
});

test('stampServiceWorker names the cache after the version', () => {
  const out = stampServiceWorker(readFileSync('sw.js', 'utf8'), '1a2b3c');
  assert.match(out, /const CACHE = 'choices-1a2b3c';/);
  assert.throws(() => stampServiceWorker('const x = 1;', 'v'), /Cache name not found/);
});
