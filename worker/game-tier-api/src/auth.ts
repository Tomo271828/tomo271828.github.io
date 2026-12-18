export interface Env { GOOGLE_CLIENT_EMAIL:string; GOOGLE_PRIVATE_KEY:string; GOOGLE_SPREADSHEET_ID:string; EDIT_PASSWORD:string; ALLOWED_ORIGIN:string; }
const attempts=new Map<string,{count:number;until:number}>();
export async function equalSecret(a:string,b:string) {
  const digest=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
  const [x,y]=await Promise.all([digest(a),digest(b)]);let diff=0;for(let i=0;i<x.length;i++) diff|=x[i]^y[i];return diff===0;
}
export async function authenticate(request:Request,env:Env) {
  const now=Date.now(), key=request.headers.get('CF-Connecting-IP')??'local';
  for(const [k,v] of attempts) if(v.until<now) attempts.delete(k);
  const entry=attempts.get(key)??{count:0,until:now+60000};
  if(entry.count>=8) return 429;
  const value=request.headers.get('Authorization')??'';
  if(!env.EDIT_PASSWORD||env.EDIT_PASSWORD.length<20) return 503;
  if(!value.startsWith('Bearer ')||!await equalSecret(value.slice(7),env.EDIT_PASSWORD)) {
    entry.count++;if(attempts.size<10000||attempts.has(key)) attempts.set(key,entry);return 401;
  }
  return 200;
}
