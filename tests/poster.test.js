import {test} from 'node:test';
import assert from 'node:assert/strict';
import {drawPosterText} from '../kcs_puzzle_tierlist/export-png.js';
test('poster caption uses white fill over a black outline below the center',()=>{
  const calls=[];
  const ctx={save(){},restore(){},measureText(s){return {width:s.length*20};},strokeText(...args){calls.push(['stroke',...args]);},fillText(...args){calls.push(['fill',...args]);}};
  drawPosterText(ctx,'通常クリア',0,0,600,900);
  assert.equal(ctx.fillStyle,'#fff');assert.equal(ctx.strokeStyle,'#000');
  assert.deepEqual(calls,[['stroke','通常クリア',300,540],['fill','通常クリア',300,540]]);
  assert.ok(ctx.lineWidth>0);
});
