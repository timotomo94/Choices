// Gives each deploy its own addresses for the page's stylesheet and scripts (styles.css?v=<version>),
// so a phone that still holds the previous deploy's files can't use them with the new page.
// The service worker gets a cache named after the version too, so old offline copies are dropped.
// Usage: node scripts/stamp-version.mjs _site <version>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PAGE_FILES = ['styles.css', 'config.js', 'src/app.js'];

/** The page: its stylesheet, config and app script. */
export function stampPage(html, version) {
  let count = 0;
  const out = html.replace(/\b(href|src)="(styles\.css|config\.js|src\/app\.js)"/g, (_, attr, url) => {
    count++;
    return `${attr}="${url}?v=${version}"`;
  });
  if (count !== PAGE_FILES.length) throw new Error(`Expected ${PAGE_FILES.length} files to stamp in index.html, found ${count}`);
  return out;
}

/** A script: its imports of the other scripts, so they all come from the same deploy. */
export function stampImports(js, version) {
  const out = js.replace(/(\bfrom\s+')(\.\/[\w-]+\.js)(')/g, (_, before, url, after) => `${before}${url}?v=${version}${after}`);
  const missed = out.match(/\bfrom\s+['"]\.\/[\w-]+\.js['"]/);
  if (missed) throw new Error(`Import left without a version: ${missed[0]}`);
  return out;
}

/** The service worker: one cache per deploy. */
export function stampServiceWorker(js, version) {
  const out = js.replace(/const CACHE = 'choices-[\w.-]+';/, `const CACHE = 'choices-${version}';`);
  if (out === js) throw new Error('Cache name not found in sw.js');
  return out;
}

function stampSite(dir, version) {
  if (!/^[\w.-]+$/.test(version ?? '')) throw new Error(`Bad version: ${version}`);
  const edit = (file, change) => writeFileSync(join(dir, file), change(readFileSync(join(dir, file), 'utf8'), version));
  edit('index.html', stampPage);
  for (const file of readdirSync(join(dir, 'src')).filter((f) => f.endsWith('.js'))) edit(join('src', file), stampImports);
  edit('sw.js', stampServiceWorker);
  console.log(`Stamped ${dir} with version ${version}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    stampSite(process.argv[2], process.argv[3]);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
