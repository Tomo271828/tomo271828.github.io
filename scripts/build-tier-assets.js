import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../kcs_puzzle_tierlist/',import.meta.url);
const files=['app.js','api.js','config.js','model.js','export-png.js','image-file.js','style.css'];
const sources=await Promise.all(files.map(async name=>[name,await readFile(new URL(name,root))]));
// A single content-derived directory versions the entire module graph, including
// transitive imports. Shared source modules remain usable by the Worker and tests.
const hash=createHash('sha256');for(const [name,data] of sources)hash.update(name).update(data);
const release=hash.digest('hex').slice(0,16),path=`assets/${release}/`;
await mkdir(new URL(path,root),{recursive:true});
for(const [name,data] of sources)await writeFile(new URL(path+name,root),data);
const index=new URL('index.html',root),html=await readFile(index,'utf8');
const updated=html.replace(/href="\.\/(?:assets\/[a-f0-9]+\/)?style\.css"/,`href="./${path}style.css"`).replace(/src="\.\/(?:assets\/[a-f0-9]+\/)?app\.js"/,`src="./${path}app.js"`);
if(!updated.includes(`src="./${path}app.js"`)||!updated.includes(`href="./${path}style.css"`))throw Error('Tier asset entry points missing');
await writeFile(index,updated);
console.log(`Tier assets generated: ${release}`);
