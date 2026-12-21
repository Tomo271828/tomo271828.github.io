import {config,tiers} from './config.js';
import {request,login,logout,editing} from './api.js';
import {normalizedName,ordered,imageLibrary} from './model.js';
import {exportPng} from './export-png.js';
import {prepareImage} from './image-file.js';
const $=id=>document.getElementById('tier-'+id);
let games=[],loaded=false,busy=false,selected=null,dirty=false,dialogKind='',dragId=null,dragTemplateId=null;
const notify=message=>{$('status').textContent=message;};
function el(tag,text,cls) {const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
function image(url,name) {const placeholder=el('span','◇','tier-placeholder');placeholder.setAttribute('aria-label',name+'の画像なし');if(!url)return placeholder;const img=el('img');img.alt=name;img.src=url;img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.replaceWith(placeholder);return img;}
function cover(url,name,text='') {const frame=el('div',undefined,'tier-cover');frame.append(image(url,name));if(text){const caption=el('span',text,'tier-image-text');if(text.length>40)caption.classList.add('tier-image-text-long');frame.append(caption);}return frame;}
function render() {
  $('auth').textContent=editing()?'編集モード終了':'編集モード';$('add').hidden=!editing()||!loaded;
  $('count').textContent=`全 ${games.length} ゲーム`;$('board').replaceChildren();renderLibrary();if(!loaded)return;
  const query=$('query').value.toLocaleLowerCase();
  if(!games.length)$('board').append(el('p','ゲームはまだ登録されていません。編集モードで追加できます。'));
  for(const tier of tiers) {
    const group=ordered(games).filter(g=>g.tier===tier.label&&(g.name+' '+g.note).toLocaleLowerCase().includes(query));
    const row=el('section',undefined,'tier-row'),label=el('div',tier.label,'tier-label');label.style.background=tier.color;label.append(el('small',`${group.length} 件`));
    const cards=el('div',undefined,'tier-cards');cards.setAttribute('aria-label',`${tier.label} のゲーム`);
    for(const g of group) {const card=el('button',undefined,'tier-card');card.type='button';card.setAttribute('aria-label',g.name);card.title=g.name;card.append(cover(g.imageUrl,g.name,g.imageText));card.onclick=()=>openGame(g);card.draggable=editing();card.addEventListener('dragstart',e=>{dragId=g.id;e.dataTransfer.setData('text/plain',g.id);});card.addEventListener('dragend',()=>dragId=null);cards.append(card);}
    if(!group.length)cards.append(el('p',query?'一致するゲームはありません':'まだゲームがありません'));
    row.append(label,cards);row.ondragover=e=>{if(editing()&&!busy&&(dragId||dragTemplateId)){e.preventDefault();e.dataTransfer.dropEffect=dragTemplateId?'copy':'move';row.classList.add('tier-drop-target');}};row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.classList.remove('tier-drop-target');};row.ondrop=e=>{e.preventDefault();row.classList.remove('tier-drop-target');if(!editing()||busy)return;if(dragTemplateId){const sourceId=dragTemplateId;dragTemplateId=null;mutate('/games/'+sourceId+'/copy','POST',{tier:tier.label});return;}const game=games.find(g=>g.id===dragId);dragId=null;if(game&&game.tier!==tier.label) mutate('/games/'+game.id,'PATCH',{tier:tier.label,expectedRevision:game.revision});};$('board').append(row);
  }
}
function renderLibrary() {
  const items=imageLibrary(games);$('library-items').replaceChildren();$('library-summary').textContent=`ゲームの画像一覧（${items.length}種類）`;
  $('library-help').textContent=editing()?'画像をTierへドラッグすると、同じゲーム名・画像のカードを追加します。移動先を選んで「追加」でも登録できます。':'編集モードで画像をTierへドラッグして追加できます。';
  if(!items.length)$('library-items').append(el('p',loaded?'登録済みの画像はありません。':'画像一覧を取得できていません。'));
  for(const game of items){
    const tile=el('div',undefined,'tier-library-tile'),button=el('button',undefined,'tier-library-image');button.type='button';button.title=game.name;button.setAttribute('aria-label',game.name);button.append(cover(game.imageUrl,game.name));button.onclick=()=>openGame(game);button.draggable=editing();
    button.ondragstart=e=>{if(!editing()||busy){e.preventDefault();return;}dragId=null;dragTemplateId=game.id;e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('text/plain',game.id);};
    button.ondragend=()=>{dragTemplateId=null;document.querySelectorAll('.tier-drop-target').forEach(row=>row.classList.remove('tier-drop-target'));};
    tile.append(button,el('span',game.name));
    if(editing()){const select=el('select');select.setAttribute('aria-label',`${game.name} の追加先Tier`);for(const tier of tiers){const option=el('option',tier.label);option.value=tier.label;select.append(option);}select.value='未攻略';const add=el('button','追加');add.type='button';add.onclick=()=>mutate('/games/'+game.id+'/copy','POST',{tier:select.value});tile.append(select,add);}
    $('library-items').append(tile);
  }
}
async function refresh() {
  if(busy)return;busy=true;$('refresh').disabled=true;notify('読み込み中…');
  try {const result=await request('/games');if(!Array.isArray(result.games))throw new Error('APIの応答形式が不正です。');games=result.games;loaded=true;$('retry').hidden=true;render();notify(`最終取得: ${new Date(result.fetchedAt).toLocaleString('ja-JP')}`);}
  catch(e){loaded=false;games=[];render();notify('取得に失敗しました: '+e.message);$('retry').hidden=false;}
  finally{busy=false;$('refresh').disabled=false;}
}
async function mutate(path,method,data) {
  if(busy)return;busy=true;$('submit').disabled=true;
  try {await request(path,method,data);$('dialog').close();dirty=false;busy=false;await refresh();notify('保存しました。 '+$('status').textContent);}
  catch(e){busy=false;const message=e.message;if(e.status===401){logout();render();}if(e.status===409||e.code==='HISTORY_PARTIAL'||e.code==='UPSTREAM'){await refresh();}notify(message);alert(message);}
  finally{busy=false;$('submit').disabled=false;}
}
function field(key,title,type='text',value='',readonly=false) {
  const label=el('label',title);let input;
  if(type==='select'){input=el('select');for(const t of tiers){const option=el('option',t.label);option.value=t.label;input.append(option);}}
  else input=el(type==='textarea'?'textarea':'input');
  if(input.tagName==='INPUT')input.type=type;input.name=key;input.value=value;input.disabled=readonly;
  if(key==='name') {input.required=true;input.maxLength=120;}if(key==='note')input.maxLength=1000;if(key==='editorName')input.maxLength=40;if(key==='imageUrl')input.maxLength=2048;if(type==='password'){input.required=true;input.autocomplete='off';}
  label.append(input);$('fields').append(label);
}
function startDialog(kind,title){dialogKind=kind;dirty=false;$('fields').replaceChildren();$('form-title').textContent=title;$('delete').hidden=true;$('submit').hidden=false;$('dialog').showModal();}
function openGame(game=null) {
  selected=game;startDialog('game',game?(editing()?'ゲームを編集':'ゲームの詳細'):'ゲームを追加');
  if(!editing()) {
    $('submit').hidden=true;
    for(const [title,value] of [['ゲーム名',game.name],['Tier',game.tier],['備考',game.note],['編集者（自己申告）',game.editorName],['登録日時',game.createdAt],['更新日時',game.updatedAt]])$('fields').append(el('p',`${title}: ${value||'—'}`));
    $('fields').append(cover(game.imageUrl,game.name,game.imageText));return;
  }
  field('name','ゲーム名（必須）','text',game?.name??'');field('tier','Tier（必須）','select',game?.tier??tiers[0].label);
  let imageValue=game?.imageUrl??'';
  field('imageUrl','画像URL（HTTPS・任意）','url',imageValue.startsWith('data:')?'':imageValue);
  const urlInput=$('form').elements.imageUrl;
  field('imageText','画像上の文字（任意・80文字まで）','text',game?.imageText??'');
  const textInput=$('form').elements.imageText;textInput.maxLength=80;
  const preview=el('div');preview.append(cover(imageValue,'保存する画像',textInput.value));
  const fileLabel=el('label','または画像ファイル（PNG・JPG、10MB以下）'),fileInput=el('input');fileInput.type='file';fileInput.accept='image/png,image/jpeg,.png,.jpg,.jpeg';fileLabel.append(fileInput);
  const fileStatus=el('p','選択画像は長辺900px以下のJPEGに圧縮して保存します。容量に応じて縮小し、透過部分は白になります。');fileStatus.setAttribute('role','status');
  const clear=el('button','画像を削除');clear.type='button';
  const updatePreview=()=>{preview.replaceChildren(cover(imageValue,'保存する画像',textInput.value));};
  textInput.oninput=updatePreview;
  urlInput.oninput=()=>{imageValue=urlInput.value.trim();fileInput.value='';updatePreview();};
  fileInput.onchange=async()=>{const file=fileInput.files?.[0];if(!file)return;busy=true;$('submit').disabled=true;urlInput.disabled=true;clear.disabled=true;fileInput.disabled=true;fileStatus.textContent='画像を変換中…';
    try{const data=await prepareImage(file);if(!$('dialog').open)return;imageValue=data;urlInput.value='';dirty=true;updatePreview();fileStatus.textContent='画像を準備しました。「保存」で反映されます。';}
    catch(error){fileInput.value='';fileStatus.textContent='画像を読み込めませんでした: '+error.message;}
    finally{busy=false;$('submit').disabled=false;urlInput.disabled=false;clear.disabled=false;fileInput.disabled=false;}
  };
  clear.onclick=()=>{imageValue='';urlInput.value='';fileInput.value='';dirty=true;updatePreview();fileStatus.textContent='「保存」で画像の削除を反映します。';};
  $('fields').append(fileLabel,fileStatus,preview,clear);
  $('form').tierImageValue=()=>imageValue;
  field('note','備考','textarea',game?.note??'');field('editorName','編集者名（自己申告）','text',game?.editorName??'');$('delete').hidden=!game;
}
function closeDialog(){if(busy)return;if(dirty&&!confirm('未保存の入力を破棄しますか？'))return;$('dialog').close();dirty=false;}
$('form').oninput=()=>dirty=true;
$('form').onsubmit=async e=>{e.preventDefault();if(busy)return;const data=Object.fromEntries(new FormData(e.target));
  if(dialogKind==='auth'){try{await login(data.password);$('dialog').close();$('fields').replaceChildren();dirty=false;render();notify('編集モードになりました。');}catch(error){alert(error.message);}return;}
  data.imageUrl=$('form').tierImageValue();
  if((!selected||normalizedName(selected.name)!==normalizedName(data.name))&&games.some(g=>g.id!==selected?.id&&normalizedName(g.name)===normalizedName(data.name))){alert('同名のゲームがあります。機種・バージョンを名前に加えてください。');return;}
  if(selected)data.expectedRevision=selected.revision;await mutate(selected?'/games/'+selected.id:'/games',selected?'PATCH':'POST',data);
};
$('dialog').addEventListener('close',()=>{if(dialogKind==='auth')$('fields').replaceChildren();});
$('dialog').addEventListener('cancel',e=>{e.preventDefault();closeDialog();});$('close').onclick=closeDialog;
const outsideDialog=e=>{const rect=$('dialog').getBoundingClientRect();return e.target===$('dialog')&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom);};
let backdropPointerId=null;
$('dialog').addEventListener('pointerdown',e=>{backdropPointerId=outsideDialog(e)?e.pointerId:null;});
$('dialog').addEventListener('pointercancel',()=>{backdropPointerId=null;});
$('dialog').addEventListener('click',e=>{const startedOutside=backdropPointerId!==null&&e.pointerId===backdropPointerId;backdropPointerId=null;if(startedOutside&&outsideDialog(e))closeDialog();});
$('delete').onclick=()=>{if(confirm(`「${selected.name}」を削除しますか？`))mutate('/games/'+selected.id,'DELETE',{expectedRevision:selected.revision,editorName:$('form').elements.editorName.value});};
$('auth').onclick=()=>{if(editing()){logout();render();notify('編集モードを終了しました。');}else{startDialog('auth','編集パスワード');field('password','共有パスワード','password');}};
$('add').onclick=()=>openGame();$('refresh').onclick=refresh;$('retry').onclick=refresh;$('query').oninput=render;
$('export').onclick=async()=>{if(!loaded){notify('先にゲームを取得してください。');return;}$('export').disabled=true;try{const failed=await exportPng(games);notify(`PNGを保存しました。${failed?`${failed} 件の画像は取得できず、名前のみ出力しました。`:''}`);}catch(e){notify(e.message);}finally{$('export').disabled=false;}};
$('mode').textContent=config.mock?'モックモード：このブラウザだけに保存します。本番共有データではありません。編集パスワードは任意の文字列です。':'';
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
setInterval(()=>{if(!document.hidden&&!$('dialog').open)refresh();},60000);refresh();
