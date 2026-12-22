import {callback,getUser,signIn,signUp,recover,updatePassword,signOut} from './auth'
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const form=$<HTMLFormElement>('auth-form'),email=$<HTMLInputElement>('email'),password=$<HTMLInputElement>('password'),submit=$<HTMLButtonElement>('submit')
let mode:'signin'|'signup'|'recover'|'reset'='signin'
const msg=(s:string,error=false)=>{$('status').textContent=s;$('status').classList.toggle('error',error)}
function setMode(next:typeof mode){
 mode=next;password.value='';msg('')
 $('auth-title').textContent=submit.textContent={signin:'Sign in',signup:'Create account',recover:'Recover password',reset:'Choose a new password'}[mode]
 $('auth-description').textContent={signin:'Use your verified email to open your workspace.',signup:'We will email you a confirmation link.',recover:'Request a password recovery link.',reset:'Enter a new password.'}[mode]
 $('email-group').hidden=mode==='reset';email.required=mode!=='reset'
 $('password-group').hidden=mode==='recover';password.required=mode!=='recover'
 password.autocomplete=mode==='signin'?'current-password':'new-password';password.minLength=mode==='signin'?6:8
 $('auth-links').hidden=mode==='reset'
}
$('mode-signin').onclick=()=>setMode('signin')
$('mode-signup').onclick=()=>setMode('signup')
$('mode-recover').onclick=()=>setMode('recover')
form.onsubmit=async e=>{
 e.preventDefault();submit.disabled=true;msg('')
 try{
  if(mode==='signin'){await signIn(email.value.trim(),password.value);location.replace('/workspace.html')}
  else if(mode==='signup'){await signUp(email.value.trim(),password.value);setMode('signin');msg('Check your email for a verification link, then sign in.')}
  else if(mode==='recover'){await recover(email.value.trim());msg('If the account exists, check your inbox.')}
  else{await updatePassword(password.value);setMode('signin');msg('Password updated. Sign in again.')}
 }catch(e){msg(e instanceof Error?e.message:'Request failed.',true)}
 finally{submit.disabled=false;password.value=''}
}
async function init(){
 submit.disabled=true
 try{
  const kind=await callback()
  if(kind==='reset'){const user=await getUser(true);setMode('reset');msg('Reset password for '+user.email)}
  else if(kind==='confirmed'){setMode('signin');$('auth-title').textContent='Email verified successfully';msg('Your account is ready. Continue to sign in.')}
  else{try{await getUser();location.replace('/workspace.html')}catch{if(new URLSearchParams(location.search).get('mode')==='signup')setMode('signup')}}
 }catch(e){await signOut();msg(e instanceof Error?e.message:'Invalid link.',true)}
 finally{submit.disabled=false}
}
void init()
