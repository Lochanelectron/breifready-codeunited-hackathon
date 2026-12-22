import {callback} from './auth'
const title=document.getElementById('title')!
const message=document.getElementById('message')!
const mark=document.getElementById('mark')!
const next=document.getElementById('continue')!
async function init(){
 try{
   const kind=await callback()
   if(kind==='reset'){location.replace('/auth.html');return}
   if(kind!=='confirmed')throw new Error('Open the confirmation link from your email, or sign in if you have already verified.')
   title.textContent='Email verified successfully'
   message.textContent='Your account is ready. You can close this tab or continue to sign in.'
   mark.textContent='✓'
 }catch(e){
   title.textContent='Verification link could not be checked'
   message.textContent=e instanceof Error?e.message:'Please sign in or request a new link.'
   mark.textContent='!'
 }finally{next.hidden=false}
}
void init()
