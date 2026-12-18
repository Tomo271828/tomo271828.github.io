import type {Env} from './auth.ts';
import {columns,historyColumns,fail,validate} from '../../../kcs_puzzle_tierlist/model.js';
export interface Game {id:string;name:string;tier:string;sortOrder:number;imageUrl:string;imageText:string;note:string;editorName:string;createdAt:string;updatedAt:string;revision:number;deletedAt:string;}
const enc=new TextEncoder();
function base64(bytes:Uint8Array) {return btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
let cached:{email:string;token:string;until:number}|undefined;
async function token(env:Env) {
  if(cached?.email===env.GOOGLE_CLIENT_EMAIL&&cached.until>Date.now()) return cached.token;
  const now=Math.floor(Date.now()/1000);
  const jwt=[{alg:'RS256',typ:'JWT'},{iss:env.GOOGLE_CLIENT_EMAIL,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}].map(v=>base64(enc.encode(JSON.stringify(v)))).join('.');
  const pem=env.GOOGLE_PRIVATE_KEY.replace(/\\n/g,'\n').replace(/-----[^-]+-----/g,'').replace(/\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
  const signature=base64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(jwt))));
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt+'.'+signature})});
  if(!response.ok) throw new Error('Google authentication failed');
  const data=await response.json() as {access_token:string};
  cached={email:env.GOOGLE_CLIENT_EMAIL,token:data.access_token,until:Date.now()+3300000};return cached.token;
}
async function api(env:Env,path:string,method='GET',body?:unknown) {
  const auth=await token(env);
  for(let attempt=0;attempt<3;attempt++) {
    const r=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(env.GOOGLE_SPREADSHEET_ID)}/values/${path}`,{method,headers:{Authorization:`Bearer ${auth}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    // Mutations are never retried: append may have succeeded despite a lost response.
    if(method==='GET'&&(r.status===429||r.status>=500)&&attempt<2) {await new Promise(resolve=>setTimeout(resolve,250*2**attempt));continue;}
    if(!r.ok) throw new Error('Sheets unavailable');return await r.json() as {values?:unknown[][]};
  } throw new Error('Sheets unavailable');
}
export function parseRows(values:unknown[][],headers=columns):Game[] {
  if(!values[0]||JSON.stringify(values[0])!==JSON.stringify(headers)) fail(503,'SCHEMA','シートのヘッダが仕様と一致しません。');
  return values.slice(1).map(row=>{
    const g=Object.fromEntries(columns.map((k,i)=>[k,row[i]??''])) as unknown as Game;
    validate({name:g.name,tier:g.tier,imageUrl:g.imageUrl,imageText:g.imageText,note:g.note,editorName:g.editorName});
    if(typeof g.id!=='string'||!/^[0-9a-f-]{36}$/i.test(g.id)||typeof g.sortOrder!=='number'||!Number.isFinite(g.sortOrder)||!Number.isInteger(g.revision)||g.revision<1||![g.createdAt,g.updatedAt].every(s=>typeof s==='string'&&Number.isFinite(Date.parse(s)))||typeof g.deletedAt!=='string'||(g.deletedAt&&!Number.isFinite(Date.parse(g.deletedAt)))) fail(503,'SCHEMA','シートのデータ形式が不正です。');
    return g;
  });
}
export async function read(env:Env) {
  const data=await api(env,'Games!A:L?valueRenderOption=UNFORMATTED_VALUE');const games=parseRows(data.values??[]);
  if(new Set(games.map(g=>g.id)).size!==games.length) fail(503,'SCHEMA','IDが重複しています。');
  return games;
}
export async function write(env:Env,games:Game[],change:{before?:Game;after:Game;action:string}) {
  const history=await api(env,'History!A1:G1');
  if(JSON.stringify(history.values?.[0])!==JSON.stringify(historyColumns)) fail(503,'SCHEMA','Historyヘッダが不正です。');
  const g=change.after, row=columns.map(k=>g[k as keyof Game]);
  if(change.before) await api(env,`Games!A${games.findIndex(x=>x.id===g.id)+2}:L${games.findIndex(x=>x.id===g.id)+2}?valueInputOption=RAW`,'PUT',{values:[row]});
  else await api(env,'Games!A:L:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[row]});
  try {await api(env,'History!A:G:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS','POST',{values:[[g.updatedAt,change.action,g.id,g.name,g.editorName,JSON.stringify(change.before??null),JSON.stringify(g)]]});}
  catch {fail(503,'HISTORY_PARTIAL','ゲームは保存されましたが履歴追加に失敗しました。再取得して確認し、管理者へ連絡してください。');}
}
