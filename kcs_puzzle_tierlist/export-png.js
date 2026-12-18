import {tiers} from './config.js';
import {ordered} from './model.js';
export async function safeImage(url,Factory=globalThis.Image) {
  if(!url) return null;
  return new Promise(resolve=>{const img=new Factory();const timer=setTimeout(()=>resolve(null),5000);img.crossOrigin='anonymous';img.onload=()=>{clearTimeout(timer);resolve(img);};img.onerror=()=>{clearTimeout(timer);resolve(null);};img.src=url;});
}
export function drawPosterText(ctx,text,x,y,width,height) {
  ctx.save();
  const fontSize=width*(text.length>40?.069:.092),lineHeight=fontSize*1.25;
  ctx.font=`800 ${fontSize}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.strokeStyle='#000';ctx.fillStyle='#fff';ctx.lineWidth=fontSize*.15;
  const lines=[];let line='';for(const char of text){if(line&&ctx.measureText(line+char).width>width*.92){lines.push(line);line='';}line+=char;}if(line)lines.push(line);
  const start=y+height*.6-(lines.length-1)*lineHeight/2;
  lines.forEach((value,i)=>{ctx.strokeText(value,x+width/2,start+i*lineHeight);ctx.fillText(value,x+width/2,start+i*lineHeight);});ctx.restore();
}
export async function exportPng(games) {
  // Export at 1/5 scale: 600x900 posters become 120x180; wrap only in PNG
  // to keep all games within the browser canvas width limit.
  const all=ordered(games),width=1400,cols=10,cardW=120,cardH=180;
  const heights=tiers.map(t=>Math.max(1,Math.ceil(all.filter(g=>g.tier===t.label).length/cols))*cardH);
  const height=100+heights.reduce((a,b)=>a+b,0);
  if(height>16000) throw new Error('ゲーム数が多く画像が大きすぎます。管理者に分割出力を依頼してください。');
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d');if(!ctx) throw new Error('Canvasを利用できません。');
  ctx.fillStyle='#101823';ctx.fillRect(0,0,width,height);ctx.fillStyle='#ffffff';ctx.font='bold 32px sans-serif';ctx.fillText('パズルゲーム 難易度Tier表',32,58);
  let y=100,failed=0;
  for(let n=0;n<tiers.length;n++) {const tier=tiers[n];ctx.fillStyle=tier.color;ctx.fillRect(16,y,104,heights[n]);ctx.fillStyle='#17212b';ctx.font=tier.label==='未攻略'?'bold 23px sans-serif':'bold 27px sans-serif';ctx.fillText(tier.label,22,y+heights[n]/2);
    const group=all.filter(g=>g.tier===tier.label);
    for(let i=0;i<group.length;i++) {const g=group[i],x=120+(i%cols)*cardW,cy=y+Math.floor(i/cols)*cardH;
      ctx.fillStyle='#253343';ctx.fillRect(x,cy,cardW,cardH);
      const img=await safeImage(g.imageUrl);if(g.imageUrl&&!img) failed++;
      if(img) {try { // Test origin cleanliness before touching the export canvas.
        const probe=document.createElement('canvas');probe.width=1;probe.height=1;const p=probe.getContext('2d');p.drawImage(img,0,0,1,1);p.getImageData(0,0,1,1);
        const scale=Math.max(cardW/img.width,cardH/img.height),sw=cardW/scale,sh=cardH/scale;
        ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,cy,cardW,cardH);
      }catch {failed++;}}
      if(g.imageText) drawPosterText(ctx,g.imageText,x,cy,cardW,cardH);
    }y+=heights[n];
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob) throw new Error('PNGの生成に失敗しました。');
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`game-tier-list-${new Date().toISOString().slice(0,10)}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return failed;
}
