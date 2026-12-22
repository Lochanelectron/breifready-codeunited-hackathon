const base=(import.meta.env.VITE_SUPABASE_URL||'').replace(/\/$/,'')
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||''
const storage='briefready.session.v1'
type Session={access_token:string;refresh_token:string;expires_at:number;recovery:boolean}
type User={id:string;email:string;email_confirmed_at?:string;is_anonymous?:boolean}
let refresh:Promise<Session>|null=null
function read():Session|null{try{return JSON.parse(sessionStorage.getItem(storage)||'null')}catch{return null}}
function clear(){sessionStorage.removeItem(storage)}
function save(data:{access_token:string;refresh_token:string;expires_in?:number;expires_at?:number},recovery=false){
  if(!data.access_token||!data.refresh_token)throw new Error('Invalid session.')
  const s={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Number(data.expires_at||Date.now()/1000+(data.expires_in||3600)),recovery}
  sessionStorage.setItem(storage,JSON.stringify(s));return s
}
async function call(path:string,method='GET',body?:unknown,token?:string){
  if(!base||!key)throw new Error('Authentication is not configured.')
  const r=await fetch(base+'/auth/v1/'+path,{method,cache:'no-store',headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)})
  const data=await r.json().catch(()=>null)
  if(!r.ok)throw new Error(data?.msg||data?.message||data?.error_description||'Authentication failed ('+r.status+').')
  return data
}
export async function getAccessToken(recovery=false):Promise<string>{
  const s=read()
  if(!s||s.recovery&&!recovery)throw new Error('Sign in with a verified email first.')
  if(s.expires_at>Date.now()/1000+60)return s.access_token
  if(!refresh)refresh=call('token?grant_type=refresh_token','POST',{refresh_token:s.refresh_token}).then(d=>save(d,s.recovery)).catch(e=>{clear();throw e}).finally(()=>{refresh=null})
  return (await refresh).access_token
}
export async function getUser(recovery=false):Promise<User>{
  const u:User=await call('user','GET',undefined,await getAccessToken(recovery))
  if(!u.id||!u.email||!u.email_confirmed_at||u.is_anonymous){clear();throw new Error('Verified email required.')}
  return u
}
const redirect=(path='/auth.html')=>encodeURIComponent(location.origin+path)
export async function signIn(email:string,password:string){
  clear();save(await call('token?grant_type=password','POST',{email,password}))
  try{return await getUser()}catch(e){clear();throw e}
}
export async function signUp(email:string,password:string){await call('signup?redirect_to='+redirect('/verified.html'),'POST',{email,password})}
export async function recover(email:string){await call('recover?redirect_to='+redirect(),'POST',{email})}
export async function callback():Promise<'reset'|'confirmed'|null>{
  const p=new URLSearchParams(location.hash.slice(1))
  if(!p.has('access_token')&&!p.has('error'))return null
  history.replaceState(null,'',location.pathname)
  if(p.has('error'))throw new Error('Email link invalid or expired.')
  clear()
  if(p.get('type')==='recovery'){
    save({access_token:p.get('access_token')||'',refresh_token:p.get('refresh_token')||'',expires_in:Number(p.get('expires_in')||3600)},true)
    await getUser(true);return 'reset'
  }
  if(p.get('type')!=='signup'&&p.get('type')!=='email')throw new Error('Unexpected email link. Sign in again.')
  const access=p.get('access_token')
  if(!access)throw new Error('Invalid verification link.')
  const verified:User=await call('user','GET',undefined,access)
  if(!verified.email_confirmed_at||verified.is_anonymous)throw new Error('Email has not been verified.')
  await call('logout?scope=local','POST',undefined,access).catch(()=>{})
  return 'confirmed'
}
export async function signOut(){
  const s=read();clear()
  if(s)await call('logout?scope=local','POST',undefined,s.access_token).catch(()=>{})
}
export async function updatePassword(password:string){
  if(!read()?.recovery)throw new Error('Request a recovery link first.')
  await call('user','PUT',{password},await getAccessToken(true));await signOut()
}
export type HistoryRow={id:string;original_request:string;brief:string;review:Record<string,unknown>;created_at:string}
export async function historyRequest(method='GET',query='',body?:unknown):Promise<HistoryRow[]>{
  const r=await fetch(base+'/rest/v1/briefs'+query,{method,cache:'no-store',headers:{apikey:key,Authorization:'Bearer '+await getAccessToken(),'Content-Type':'application/json',Prefer:'return=representation'},...(body!==undefined?{body:JSON.stringify(body)}:{})})
  if(!r.ok)throw new Error('History request failed ('+r.status+').')
  return await r.json().catch(()=>[])
}
