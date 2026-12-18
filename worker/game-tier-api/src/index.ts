import {authenticate,type Env} from './auth.ts';
import {read,write} from './sheets.ts';
import {ApiError,fail,change,copyGame,ordered,publicGame} from '../../../kcs_puzzle_tierlist/model.js';
async function body(request:Request) {
  if(!request.headers.get('Content-Type')?.startsWith('application/json')) fail(415,'CONTENT_TYPE','JSONで送信してください。');
  const reader=request.body?.getReader();if(!reader) fail(400,'JSON','本文が必要です。');
  const chunks:Uint8Array[]=[];let size=0;
  while(true) {const item=await reader!.read();if(item.done) break;size+=item.value.length;if(size>65536) {await reader!.cancel();fail(413,'TOO_LARGE','本文が大きすぎます。');}chunks.push(item.value);}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  try {const v=JSON.parse(new TextDecoder().decode(bytes));if(!v||typeof v!=='object'||Array.isArray(v)) throw 0;return v;}catch{fail(400,'JSON','JSON形式が不正です。');}
}
export default {async fetch(request:Request,env:Env):Promise<Response> {
  const headers:Record<string,string>={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'};
  if(request.headers.get('Origin')===env.ALLOWED_ORIGIN) headers['Access-Control-Allow-Origin']=env.ALLOWED_ORIGIN;
  const reply=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
  try {
    const url=new URL(request.url), path=url.pathname;
    if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname)) fail(400,'HTTPS','HTTPSが必要です。');
    if(request.method==='OPTIONS') {headers['Access-Control-Allow-Methods']='GET, POST, PATCH, DELETE, OPTIONS';headers['Access-Control-Allow-Headers']='Authorization, Content-Type';return new Response(null,{status:204,headers});}
    if(path==='/api/games'&&request.method==='GET') return reply({games:ordered(await read(env)).map(publicGame),fetchedAt:new Date().toISOString()});
    const id=path.match(/^\/api\/games\/([0-9a-f-]{36})$/i)?.[1];
    const copyId=path.match(/^\/api\/games\/([0-9a-f-]{36})\/copy$/i)?.[1];
    if(!(path==='/api/auth/check'&&request.method==='POST')&&!(path==='/api/games'&&request.method==='POST')&&!(copyId&&request.method==='POST')&&!(id&&['PATCH','DELETE'].includes(request.method))) fail(405,'METHOD','対応していないパスまたはメソッドです。');
    const status=await authenticate(request,env);if(status!==200) fail(status,status===429?'RATE_LIMIT':status===503?'CONFIG':'UNAUTHORIZED',status===429?'しばらく待って再試行してください。':'編集認証を確認してください。');
    if(path==='/api/auth/check') return reply({ok:true});
    const input=await body(request), games=await read(env), update=copyId?copyGame(games,copyId,input):change(games,request.method,id,input);
    await write(env,games,update);return reply(publicGame(update.after),request.method==='POST'?201:200);
  }catch(error) {if(error instanceof ApiError) return reply({error:{code:error.code,message:error.message}},error.status);return reply({error:{code:'UPSTREAM',message:'保存先との通信に失敗しました。変更結果が不明な場合は再取得して確認してください。'}},503);}
}};
