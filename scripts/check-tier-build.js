import {readFile,access} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('../kcs_puzzle_tierlist/',import.meta.url);
const html=await readFile(new URL('index.html',root),'utf8');
if(!html.includes('noindex,nofollow,noarchive'))throw Error('robots missing');
for(const file of ['app.js','api.js','config.js','model.js','export-png.js','image-file.js','style.css']) await access(new URL(file,root));
const entry=html.match(/src="\.\/(assets\/[a-f0-9]{16}\/)app\.js"/)?.[1];
assert.ok(entry,'entry point must use a content version');
assert.ok(html.includes(`href="./${entry}style.css"`),'CSS and JS must use the same release');
for(const file of ['app.js','api.js','config.js','model.js','export-png.js','image-file.js','style.css']) {
  const original=await readFile(new URL(file,root)),built=await readFile(new URL(entry+file,root));
  assert.deepEqual(built,original,`stale release asset: ${file}`);
  for(const match of built.toString().matchAll(/from ['"]\.\/([^'"]+)['"]/g))await access(new URL(entry+match[1],root));
}
console.log('Content-versioned entry, complete module graph, and CSS verified.');
