import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareImage,checkImageFile,maxImageDataLength} from '../kcs_puzzle_tierlist/image-file.js';
import {validate} from '../kcs_puzzle_tierlist/model.js';
test('image input accepts PNG/JPG, rejects other formats and large files',()=>{
  for(const type of ['image/png','image/jpeg'])assert.doesNotThrow(()=>checkImageFile({type,size:1024}));
  assert.throws(()=>checkImageFile({type:'image/svg+xml',size:1024}));
  assert.throws(()=>checkImageFile({type:'image/png',size:11*1024*1024}));
});
test('only bounded JPEG data URLs and HTTPS URLs are accepted for stored images',()=>{
  const jpeg='data:image/jpeg;base64,'+btoa('\xff\xd8\xff\x00\xff\xd9');
  assert.equal(validate({imageUrl:jpeg,expectedRevision:1},true).imageUrl,jpeg);
  for(const imageUrl of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,bm90LWpwZWc=', 'data:text/html,<script>', 'data:image/jpeg;base64,'+'A'.repeat(maxImageDataLength)]) {
    assert.throws(()=>validate({imageUrl,expectedRevision:1},true));
  }
});
test('raster conversion fits 320px, compresses, flattens transparency and releases bitmap',async()=>{
  const previousDocument=globalThis.document,previousBitmap=globalThis.createImageBitmap;
  let closed=false,white=false,calls=0;
  const bitmap={width:1920,height:1080,close(){closed=true;}};
  const canvas={getContext(){return {set fillStyle(value){white=value==='#fff';},fillRect(){},drawImage(){}};},toDataURL(type){assert.equal(type,'image/jpeg');return ++calls===1?'x'.repeat(maxImageDataLength+1):'data:image/jpeg;base64,/9j/ANn/2Q==';}};
  globalThis.createImageBitmap=async()=>bitmap;globalThis.document={createElement(){return canvas;}};
  try {assert.ok((await prepareImage({type:'image/png',size:100})).startsWith('data:image/jpeg;'));assert.equal(canvas.width,320);assert.equal(canvas.height,180);assert.ok(white);assert.ok(closed);assert.equal(calls,2);}
  finally{globalThis.document=previousDocument;globalThis.createImageBitmap=previousBitmap;}
});
