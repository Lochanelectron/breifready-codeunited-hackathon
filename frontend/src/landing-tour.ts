import { getUser } from './auth'
import { initWalkthrough } from './walkthrough'
initWalkthrough('landing')
// Same-origin navigation preserves the tab's existing session. Never call signOut here.
void getUser().then(()=>{
 for(const id of ['cover-signin','cover-open','cover-primary']){
  const link=document.getElementById(id) as HTMLAnchorElement|null
  if(link){link.href='/workspace.html';link.textContent=id==='cover-signin'?'Workspace':'Open workspace ↗'}
 }
}).catch(()=>{/* No verified session: retain the sign-in and guest entry points. */})
