import {test} from 'node:test';
import assert from 'node:assert/strict';
import {change,copyGame,imageLibrary,validate,ordered,publicGame,columns} from '../kcs_puzzle_tierlist/model.js';
import {safeImage} from '../kcs_puzzle_tierlist/export-png.js';
import {authenticate,equalSecret} from '../worker/game-tier-api/src/auth.ts';
import worker from '../worker/game-tier-api/src/index.ts';
import {parseRows} from '../worker/game-tier-api/src/sheets.ts';
import {tiers} from '../kcs_puzzle_tierlist/config.js';
const input={name:'Celeste',tier:'S',imageUrl:'',note:'=1+1',editorName:'Alice'};
test('image copies have independent IDs, revisions and captions; ordinary duplicates remain rejected',()=>{
  const source=change([],'POST',undefined,{...input,imageUrl:'https://example.test/poster.jpg',imageText:'元の文字'}).after;
  const copy=copyGame([source],source.id,{tier:'A'}).after;
  assert.notEqual(copy.id,source.id);assert.equal(copy.name,source.name);assert.equal(copy.imageUrl,source.imageUrl);assert.equal(copy.tier,'A');assert.equal(copy.imageText,'');assert.equal(copy.editorName,'');assert.equal(copy.revision,1);
  assert.equal(imageLibrary([source,copy]).length,1);
  const edited=change([source,copy],'PATCH',copy.id,{imageText:'コピーの文字',expectedRevision:1}).after;
  assert.equal(edited.imageText,'コピーの文字');assert.equal(source.imageText,'元の文字');
  assert.throws(()=>change([source,copy],'POST',undefined,{...input}),{code:'DUPLICATE'});
  assert.throws(()=>copyGame([source],source.id,{tier:'X'}));
  assert.throws(()=>copyGame([source],source.id,{tier:'S',name:'別タイトル'}));
  assert.throws(()=>copyGame([{...source,deletedAt:new Date().toISOString()}],source.id,{tier:'S'}),{code:'NOT_FOUND'});
});
test('seven tiers and image captions are validated, stored and returned',()=>{
  assert.deepEqual(tiers.map(t=>t.label),['SSS','SS','S','A','B','C','未攻略']);
  for(const tier of tiers)assert.equal(validate({...input,tier:tier.label}).tier,tier.label);
  assert.throws(()=>validate({...input,tier:'D'}));
  assert.throws(()=>validate({...input,imageText:'x'.repeat(81)}));
  const g=change([],'POST',undefined,{...input,imageText:'<テスト> 通常クリア'}).after;
  assert.equal(publicGame(g).imageText,'<テスト> 通常クリア');
  assert.equal(parseRows([columns,columns.map(k=>g[k])])[0].imageText,g.imageText);
  assert.equal(change([g],'PATCH',g.id,{imageText:'',expectedRevision:1}).after.imageText,'');
});
test('validation rejects unsafe URLs, unknown fields, missing name, unknown tiers and overlong fields',()=>{
  for(const data of [{...input,imageUrl:'javascript:alert(1)'},{...input,imageUrl:'http://example.com'},{...input,tier:'X'},{...input,name:''},{...input,note:'x'.repeat(1001)},{...input,secret:'x'}])assert.throws(()=>validate(data));
  assert.equal(validate(input).note,'=1+1');
});
test('add, move to end, duplicate, revision conflict, soft deletion',()=>{
  const first=change([],'POST',undefined,input).after;
  assert.equal(first.revision,1);
  assert.throws(()=>change([first],'POST',undefined,{...input,name:' CELESTE '}),{code:'DUPLICATE'});
  assert.throws(()=>change([first],'PATCH',first.id,{tier:'A',expectedRevision:2}),{code:'CONFLICT'});
  const moved=change([first],'PATCH',first.id,{tier:'A',expectedRevision:1}).after;
  assert.equal(moved.tier,'A');assert.equal(moved.revision,2);
  const deleted=change([moved],'DELETE',moved.id,{expectedRevision:2}).after;
  assert.ok(deleted.deletedAt);assert.equal(ordered([deleted]).length,0);assert.equal('deletedAt' in publicGame(first),false);
});
test('sheet headers and stored types checked',()=>{
  assert.throws(()=>parseRows([['wrong']]));const g=change([],'POST',undefined,input).after;
  assert.equal(parseRows([columns,columns.map(k=>g[k])])[0].name,'Celeste');
  assert.throws(()=>parseRows([columns,columns.map(k=>k==='revision'?'bad':g[k])]));
});
test('constant digest comparison, authentication and throttling',async()=>{
  assert.ok(await equalSecret('abc','abc'));assert.equal(await equalSecret('a','b'),false);
  const env={EDIT_PASSWORD:'test-only-long-password-123456'};
  assert.equal(await authenticate(new Request('https://api.test',{headers:{Authorization:'Bearer '+env.EDIT_PASSWORD}}),env),200);
  for(let i=0;i<8;i++)assert.equal(await authenticate(new Request('https://api.test',{headers:{'CF-Connecting-IP':'test'}}),env),401);
  assert.equal(await authenticate(new Request('https://api.test',{headers:{'CF-Connecting-IP':'test'}}),env),429);
});
test('configured short passwords work; missing secrets remain unavailable',async()=>{
  const request=new Request('https://api.test',{headers:{Authorization:'Bearer abc','CF-Connecting-IP':'short-password-test'}});
  assert.equal(await authenticate(request,{EDIT_PASSWORD:'abc'}),200);
  assert.equal(await authenticate(request,{EDIT_PASSWORD:''}),503);
});
test('direct writes require authentication; CORS does not authorize',async()=>{
  for(const [method,path] of [['POST','/api/games'],['POST','/api/games/11111111-1111-1111-1111-111111111111/copy'],['PATCH','/api/games/11111111-1111-1111-1111-111111111111'],['DELETE','/api/games/11111111-1111-1111-1111-111111111111']]) {
    const r=await worker.fetch(new Request('https://api.test'+path,{method,headers:{Origin:'https://tomo271828.github.io'}}),{EDIT_PASSWORD:'test-only-long-password-123456',ALLOWED_ORIGIN:'https://tomo271828.github.io'});assert.equal(r.status,401);assert.equal(r.headers.get('Cache-Control'),'no-store');
  }
});
test('PNG image failure falls back to text without rejecting',async()=>{
  class FailedImage {set src(value){queueMicrotask(()=>this.onerror());}}
  assert.equal(await safeImage('https://invalid.test/a.png',FailedImage),null);assert.equal(await safeImage(''),null);
});
test('Worker Google integration: RAW persistence, history, conflict, soft delete and upstream failure',async()=>{
  const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
  const pem=Buffer.from(await crypto.subtle.exportKey('pkcs8',keys.privateKey)).toString('base64');
  const env={EDIT_PASSWORD:'integration-test-password-12345',GOOGLE_CLIENT_EMAIL:'integration@example.test',GOOGLE_PRIVATE_KEY:pem,GOOGLE_SPREADSHEET_ID:'test',ALLOWED_ORIGIN:'https://site.test'};
  const rows=[columns],history=[];let unavailable=false;
  const original=globalThis.fetch;
  globalThis.fetch=async(url,options={})=>{
    if(String(url).includes('oauth2.googleapis.com'))return Response.json({access_token:'fake'});
    if(unavailable)return new Response('',{status:403});
    const u=String(url);
    if(options.method==='GET') {
      if(!u.includes('History'))assert.ok(u.includes('valueRenderOption=UNFORMATTED_VALUE'));
      return Response.json({values:u.includes('History')?[['timestamp','action','gameId','gameName','editorName','beforeJson','afterJson']]:rows});
    }
    assert.ok(u.includes('valueInputOption=RAW'));
    const values=JSON.parse(options.body).values;
    if(u.includes('History'))history.push(...values);
    else if(options.method==='PUT')rows[Number(u.match(/Games!A(\d+):/)[1])-1]=values[0];else rows.push(...values);
    return Response.json({});
  };
  const call=(method,path,data)=>worker.fetch(new Request('https://api.test/api'+path,{method,headers:{Authorization:'Bearer '+env.EDIT_PASSWORD,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),env);
  try {
    let r=await call('POST','/games',{...input,imageUrl:'https://example.test/poster.jpg'});assert.equal(r.status,201);const g=await r.json();assert.equal(rows[1][5],'=1+1');
    r=await call('PATCH','/games/'+g.id,{tier:'A',expectedRevision:1});assert.equal(r.status,200);
    r=await call('PATCH','/games/'+g.id,{tier:'B',expectedRevision:1});assert.equal(r.status,409);
    r=await call('POST','/games/'+g.id+'/copy',{tier:'SSS'});assert.equal(r.status,201);const copy=await r.json();assert.notEqual(copy.id,g.id);assert.equal(copy.imageUrl,g.imageUrl);
    r=await call('PATCH','/games/'+copy.id,{expectedRevision:1,imageText:'別条件'});assert.equal(r.status,200);
    r=await call('DELETE','/games/'+copy.id,{expectedRevision:2});assert.equal(r.status,200);
    r=await call('DELETE','/games/'+g.id,{expectedRevision:2});assert.equal(r.status,200);assert.ok(rows[1][10]);assert.equal(history.length,6);
    r=await call('GET','/games');assert.deepEqual((await r.json()).games,[]);
    unavailable=true;r=await call('GET','/games');assert.equal(r.status,503);assert.equal('games' in await r.json(),false);
  }finally{globalThis.fetch=original;}
});
