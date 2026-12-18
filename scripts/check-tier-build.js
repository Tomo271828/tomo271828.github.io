import {readFile,access} from 'node:fs/promises';
const root=new URL('../kcs_puzzle_tierlist/',import.meta.url);
const html=await readFile(new URL('index.html',root),'utf8');
if(!html.includes('noindex,nofollow,noarchive'))throw Error('robots missing');
for(const file of ['app.js','api.js','config.js','model.js','export-png.js','image-file.js','style.css']) await access(new URL(file,root));
console.log('Static Pages entry and relative assets verified; no bundling required.');
