// One-time schema migration. Run from the repository root; no credentials are logged.
import {readFile,writeFile} from 'node:fs/promises';
import {createSign} from 'node:crypto';
import {columns} from '../kcs_puzzle_tierlist/model.js';
const env=JSON.parse(await readFile('.env.tier-secrets.json','utf8'));
const now=Math.floor(Date.now()/1000),encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:env.GOOGLE_CLIENT_EMAIL,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600});
const signature=createSign('RSA-SHA256').update(jwt).sign(env.GOOGLE_PRIVATE_KEY,'base64url');
const auth=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt+'.'+signature})});
if(!auth.ok)throw Error('Google authentication failed');
const {access_token}=await auth.json();
const base=`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(env.GOOGLE_SPREADSHEET_ID)}/values`;
async function call(path,method='GET',body){const response=await fetch(base+path,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(!response.ok)throw Error('Sheets migration failed: '+response.status);return response.json();}
const snapshot=await call('/Games!A:L?valueRenderOption=UNFORMATTED_VALUE');
const old=columns.slice(0,-1);
if(![JSON.stringify(old),JSON.stringify(columns)].includes(JSON.stringify(snapshot.values?.[0])))throw Error('Unexpected header; migration aborted');
await writeFile(`.env.tier-sheet-backup-${Date.now()}.json`,JSON.stringify(snapshot));
const data=[{range:'Games!A1:L1',values:[columns]}];
let moved=0;
for(let i=1;i<snapshot.values.length;i++)if(snapshot.values[i][2]==='D') {data.push({range:`Games!C${i+1}`,values:[['未攻略']]});moved++;}
await call(':batchUpdate','POST',{valueInputOption:'RAW',data});
console.log(`Sheet schema migrated; D → 未攻略: ${moved} rows. Local backup saved (gitignored).`);
