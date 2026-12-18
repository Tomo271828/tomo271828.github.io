import {tiers} from './config.js';
import {maxImageDataLength} from './image-file.js';
export const columns = ['id','name','tier','sortOrder','imageUrl','note','editorName','createdAt','updatedAt','revision','deletedAt','imageText'];
export const historyColumns = ['timestamp','action','gameId','gameName','editorName','beforeJson','afterJson'];
export class ApiError extends Error { constructor(status,code,message) {super(message);this.status=status;this.code=code;} }
export function fail(status,code,message) {throw new ApiError(status,code,message);}
export function validate(input, patch=false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400,'VALIDATION','入力形式が不正です。');
  const allowed=['name','tier','imageUrl','imageText','note','editorName',...(patch?['expectedRevision']:[])];
  if(Object.keys(input).some(k=>!allowed.includes(k))) fail(400,'VALIDATION','不明な項目があります。');
  const result={};
  for(const [key,max] of [['name',120],['tier',40],['imageUrl',maxImageDataLength],['imageText',80],['note',1000],['editorName',40]]) {
    if(!(key in input) && patch) continue;
    const value=input[key] ?? '';
    if(typeof value!=='string'||value.length>max) fail(400,'VALIDATION',`${key} の長さ・型が不正です。`);
    result[key]=value.trim();
  }
  if('name' in result && !result.name) fail(400,'VALIDATION','ゲーム名を入力してください。');
  if('tier' in result && !tiers.some(t=>t.label===result.tier)) fail(400,'VALIDATION','Tierが不正です。');
  if(result.imageUrl) {
    const value=result.imageUrl;
    if(value.startsWith('data:')) {
      if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) fail(400,'VALIDATION','保存画像の形式が不正です。');
      try {const bytes=atob(value.slice(23));if(bytes.length<4||!bytes.startsWith('\xff\xd8\xff')||!bytes.endsWith('\xff\xd9')) throw 0;}catch{fail(400,'VALIDATION','JPEG画像のデータが不正です。');}
    } else {try {const u=new URL(value);if(value.length>2048||u.protocol!=='https:'||u.username||u.password) throw 0;}catch {fail(400,'VALIDATION','画像はHTTPS URLまたは選択したPNG・JPGを指定してください。');}}
  }
  if(patch && (!Number.isInteger(input.expectedRevision)||input.expectedRevision<1)) fail(400,'VALIDATION','revisionが不正です。');
  return result;
}
export const normalizedName = name=>name.trim().normalize('NFKC').toLocaleLowerCase('ja');
export function ordered(games) {return [...games].filter(g=>!g.deletedAt).sort((a,b)=>tiers.findIndex(t=>t.label===a.tier)-tiers.findIndex(t=>t.label===b.tier)||a.sortOrder-b.sortOrder||a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id));}
export function change(games,method,id,input,allowDuplicate=false) {
  const now=new Date().toISOString();
  const before=games.find(g=>g.id===id&&!g.deletedAt);
  if(method!=='POST'&&!before) fail(404,'NOT_FOUND','ゲームが見つかりません。');
  if(before && before.revision!==input.expectedRevision) fail(409,'CONFLICT','別の編集が行われました。最新データで再編集してください。');
  let fields;
  if(method==='DELETE') {
    if(Object.keys(input).some(k=>!['expectedRevision','editorName'].includes(k))) fail(400,'VALIDATION','不明な項目です。');
    fields=validate({editorName:input.editorName??'',expectedRevision:input.expectedRevision},true);
  } else fields=validate(input,method!=='POST');
  const after={...(before??{id:crypto.randomUUID(),createdAt:now,deletedAt:''}),...fields,updatedAt:now,revision:(before?.revision??0)+1};
  if(method==='DELETE') after.deletedAt=now;
  else {
    const nameChanged=!before||normalizedName(before.name)!==normalizedName(after.name);
    if(nameChanged&&!allowDuplicate&&games.some(g=>!g.deletedAt&&g.id!==id&&normalizedName(g.name)===normalizedName(after.name))) fail(409,'DUPLICATE','同名のゲームがあります。機種・バージョンを名前に加えてください。');
    if(!before||before.tier!==after.tier) after.sortOrder=Math.max(0,...games.filter(g=>!g.deletedAt&&g.tier===after.tier).map(g=>g.sortOrder))+1;
  }
  return {before,after,action:method==='POST'?'ADD':method==='DELETE'?'DELETE':before.tier!==after.tier?'MOVE':'UPDATE'};
}
export function publicGame(g) {const {deletedAt,...result}=g;return result;}
export function copyGame(games,id,input) {
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>k!=='tier')) fail(400,'VALIDATION','追加先のTierのみ指定してください。');
  const source=games.find(g=>g.id===id&&!g.deletedAt&&g.imageUrl);
  if(!source) fail(404,'NOT_FOUND','元の画像が見つかりません。最新データを読み込んでください。');
  return change(games,'POST',undefined,{name:source.name,imageUrl:source.imageUrl,tier:input.tier,imageText:'',note:'',editorName:''},true);
}
export function imageLibrary(games) {
  const unique=new Map();for(const game of games)if(!game.deletedAt&&game.imageUrl&&!unique.has(game.imageUrl))unique.set(game.imageUrl,game);
  return [...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja'));
}
