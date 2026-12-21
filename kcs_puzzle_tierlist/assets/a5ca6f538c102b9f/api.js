import {config} from './config.js';
import {ApiError,change,copyGame,ordered,publicGame} from './model.js';
let password='';
export const editing=()=>Boolean(password);
export const logout=()=>{password='';};
export async function request(path,method='GET',data) {
  if(config.mock) {
    if(path==='/auth/check') {if(!password) throw new Error('パスワードを入力してください。');return {ok:true};}
    const games=JSON.parse(localStorage.getItem('tier-mock-games')??'[]');
    if(method==='GET') return {games:ordered(games).map(publicGame),fetchedAt:new Date().toISOString()};
    if(!password) throw new Error('編集認証が必要です。');
    const update=path.endsWith('/copy')&&method==='POST'?copyGame(games,path.split('/')[2],data):change(games,method,path.split('/')[2],data);
    const index=games.findIndex(g=>g.id===update.after.id);
    if(index<0) games.push(update.after);else games[index]=update.after;
    localStorage.setItem('tier-mock-games',JSON.stringify(games));return publicGame(update.after);
  }
  if(!config.apiBaseUrl) throw new Error('API URLが未設定です。管理者が設定してください。');
  const response=await fetch(config.apiBaseUrl.replace(/\/$/,'')+'/api'+path,{method,cache:'no-store',headers:{...(password?{Authorization:'Bearer '+password}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
  const result=await response.json();if(!response.ok) throw new ApiError(response.status,result.error?.code,result.error?.message??'通信に失敗しました。');return result;
}
export async function login(value) {password=value;try {await request('/auth/check','POST');}catch(e){logout();throw e;}}
