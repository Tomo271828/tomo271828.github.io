import {tiers} from './config.js';
import {ordered} from './model.js';
export async function safeImage(url,Factory=globalThis.Image) {
  if(!url) return null;
  return new Promise(resolve=>{const img=new Factory();const timer=setTimeout(()=>resolve(null),5000);img.crossOrigin='anonymous';img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);resolve(null);};img.src=url;});
}
function wrap(ctx,text,x,y,width,lineHeight,maxLines=5) {
  let line='',count=0;for(const char of text) {if(ctx.measureText(line+char).width>width){ctx.fillText(line,x,y);y+=lineHeight;line='';if(++count>=maxLines-1) {ctx.fillText('…',x,y);return;}}line+=char;}ctx.fillText(line,x,y);
}
export async function exportPng(games) {
  const all=ordered(games),width=1400,cols=8,cardW=151,cardH=190;
  const heights=tiers.map(t=>Math.max(1,Math.ceil(all.filter(g=>g.tier===t.label).length/cols))*cardH+24);
  const height=100+heights.reduce((a,b)=>a+b,0);
  if(height>16000) throw new Error('ゲーム数が多く画像が大きすぎます。管理者に分割出力を依頼してください。');
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');if(!ctx) throw new Error('Canvasを利用できません。');
  ctx.fillStyle='#101823';ctx.fillRect(0,0,width,height);ctx.fillStyle='#ffffff';ctx.font='bold 32px sans-serif';ctx.fillText('パズルゲーム 難易度Tier表',32,58);
  let y=100,failed=0;
  for(let n=0;n<tiers.length;n++) {const tier=tiers[n];ctx.fillStyle=tier.color;ctx.fillRect(16,y,90,heights[n]-8);ctx.fillStyle='#17212b';ctx.font=tier.label==='未攻略'?'bold 23px sans-serif':'bold 30px sans-serif';ctx.fillText(tier.label,22,y+55);
    const group=all.filter(g=>g.tier===tier.label);
    for(let i=0;i<group.length;i++) {const g=group[i],x=120+(i%cols)*158,cy=y+12+Math.floor(i/cols)*cardH;
      ctx.fillStyle='#253343';ctx.fillRect(x,cy,cardW,178);
      const img=await safeImage(g.imageUrl);if(g.imageUrl&&!img) failed++;
      if(img) {try { // Test origin cleanliness before touching the export canvas.
        const probe=document.createElement('canvas');probe.width=1;probe.height=1;const p=probe.getContext('2d');p.drawImage(img,0,0,1,1);p.getImageData(0,0,1,1);ctx.drawImage(img,x+8,cy+8,135,90);
      }catch {failed++;}}
      if(g.imageText) {ctx.fillStyle='rgba(0,0,0,.5)';ctx.fillRect(x+8,cy+8,135,90);ctx.fillStyle='#fff';const long=g.imageText.length>40;ctx.font=long?'bold 9px sans-serif':'bold 13px sans-serif';wrap(ctx,g.imageText,x+13,cy+22,125,long?10:16,long?8:5);}
      ctx.fillStyle='#fff';ctx.font='16px sans-serif';wrap(ctx,g.name,x+8,cy+119,135,20,3);
    }y+=heights[n];
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob) throw new Error('PNGの生成に失敗しました。');
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`game-tier-list-${new Date().toISOString().slice(0,10)}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return failed;
}
