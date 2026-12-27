import './walkthrough.css'

type Page = 'landing' | 'workspace'
type Step = {target:string; title:string; body:string}
const key='briefready.walkthrough.v1'
const welcomeKey='briefready.welcome.v1'
const landing:Step[]=[
 {target:'.intro',title:'From request to clear brief',body:'BriefReady turns rough instructions into a structured brief with evidence, open questions and a deliverables checklist. Try the sample on the right without using AI.'},
 {target:'.intro .actions',title:'Choose how to start',body:'Open the workspace without an account. Optional sign-in enables private cloud history.'}
]
const workspace:Step[]=[
 {target:'#panel-request-title',title:'Start with your own words',body:'Type or paste your request in this panel. Include the goal, budget, constraints and deadline if you know them.'},
 {target:'#btn-generate',title:'Generate, attach or dictate',body:'Generate brief starts the review. You can also attach documents or images, dictate a request and fix grammar using the controls beside it.'},
 {target:'#panel-brief-title',title:'Make the brief your own',body:'Edit the output, choose tone and length, read it aloud, copy or export it. Undo restores your previous edit; Versions compares saved revisions and restores earlier ones without losing the current work.'},
 {target:'#requirements-list',title:'Check the evidence',body:'Requirements are marked Confirmed, Unclear or Missing. Read the supporting quotes, conflict notices, readiness explanation and checklist. Unknowns are not assumed.'},
 {target:'#clarification-panel',title:'Resolve the important questions',body:'Answer essential decisions first, then optional details if useful. Resolve competing values explicitly and approve an update only when ready. Your answers guide the revised brief.'},
 {target:'#brief-sidebar',title:'Return to your work',body:'Briefs save automatically in your browser, or in private cloud history if signed in. Open, pin or delete them here. Use Save now to retry a save. Use Help to replay this tour any time.'}
]
function readSeen(){try{return localStorage.getItem(key)==='seen'}catch{return false}}
function markSeen(){try{localStorage.setItem(key,'seen')}catch{/* Storage can be unavailable in private browsing. */}}
function readWelcome(){try{return localStorage.getItem(welcomeKey)==='seen'}catch{return false}}
function markWelcome(){try{localStorage.setItem(welcomeKey,'seen')}catch{/* Storage can be unavailable in private browsing. */}}
export function initWalkthrough(page:Page){
 const help=document.querySelector<HTMLButtonElement>('#btn-help')
 if(!help||document.getElementById('walkthrough-dialog'))return
 const params=new URLSearchParams(location.search)
 const incoming=page==='workspace'&&params.get('tour')==='continue'
 if(incoming){params.delete('tour');history.replaceState(history.state,'',location.pathname+(params.size?'?'+params.toString():'')+location.hash)}
 const steps=page==='landing'?landing:workspace
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 const dialog=document.createElement('dialog')
 dialog.id='walkthrough-dialog'
 dialog.setAttribute('aria-labelledby','tour-title')
 dialog.setAttribute('aria-describedby','tour-description')
 dialog.innerHTML='<div class="tour-spotlight" hidden aria-hidden="true"></div><svg class="tour-arrow" hidden aria-hidden="true"><path class="tour-brush-echo"/><path class="tour-brush"/><path class="tour-arrowhead"/></svg><section class="tour-card"><div class="tour-top"><img src="/brand/mascot-waving.svg" width="68" height="80" alt="" class="tour-mascot"><div><div class="tour-kicker">BRIEFREADY GUIDE</div><div class="tour-count" id="tour-count"></div></div><button type="button" class="tour-close" aria-label="Close walkthrough">×</button></div><h2 id="tour-title"></h2><p id="tour-description"></p><div class="tour-progress" hidden aria-hidden="true"><span></span></div><div class="tour-actions"><button type="button" id="tour-back">Back</button><button type="button" id="tour-skip">Skip</button><button type="button" class="tour-primary" id="tour-next">Walkthrough</button></div></section>'
 document.body.append(dialog)
 const get=<T extends HTMLElement=HTMLElement>(s:string)=>dialog.querySelector<T>(s)!
 const card=get('.tour-card'),spot=get('.tour-spotlight'),title=get('#tour-title'),body=get('#tour-description'),count=get('#tour-count'),progress=get('.tour-progress')
 const arrow=dialog.querySelector<SVGSVGElement>('.tour-arrow')!
 const stroke=arrow.querySelector<SVGPathElement>('.tour-brush')!
 const echo=arrow.querySelector<SVGPathElement>('.tour-brush-echo')!
 const head=arrow.querySelector<SVGPathElement>('.tour-arrowhead')!
 const next=get<HTMLButtonElement>('#tour-next'),back=get<HTMLButtonElement>('#tour-back'),skip=get<HTMLButtonElement>('#tour-skip')
 let step=-1,fromLanding=incoming,previousFocus:HTMLElement|null=null,frame=0,queued=false
 const visible=()=>dialog.open
 const total=()=>page==='landing'||fromLanding?8:6
 const number=()=>page==='workspace'&&fromLanding?step+3:step+1
 function acknowledgeTour(){
  markSeen();markWelcome();help?.classList.remove('help-first-visit')
 }
 function finish(){
  if(step<0)markWelcome();else acknowledgeTour()
  cancelAnimationFrame(frame);queued=false
  if(dialog.open)dialog.close()
 }
 function resolveTarget(selector:string){const el=document.querySelector<HTMLElement>(selector);return selector==='#requirements-list'&&el?el.parentElement:el}
 function layout(){
  if(!visible())return
  const vw=innerWidth,vh=innerHeight,pad=12
  card.style.left='';card.style.top='';card.classList.toggle('tour-welcome',step<0)
  if(step<0){spot.hidden=true;arrow.setAttribute('hidden','');card.classList.add('tour-welcome');return}
  card.classList.remove('tour-welcome')
  const target=resolveTarget(steps[step].target)
  if(!target){spot.hidden=true;arrow.setAttribute('hidden','');card.classList.add('tour-welcome');return}
  const r=target.getBoundingClientRect(),b=card.getBoundingClientRect()
  const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(Math.max(min,max),n))
  const x=clamp(r.left-5,pad,vw-pad),y=clamp(r.top-5,pad,vh-pad)
  const right=clamp(r.right+5,x+2,vw-pad),bottom=clamp(r.bottom+5,y+2,vh-pad)
  // Large panels are highlighted at their visible area, without blocking the tour controls.
  if(r.bottom<0||r.top>vh){spot.hidden=true;arrow.setAttribute('hidden','');card.classList.add('tour-welcome');return}
  spot.hidden=false
  Object.assign(spot.style,{left:x+'px',top:y+'px',width:(right-x)+'px',height:(bottom-y)+'px'})
  const cx=(x+right)/2,cy=(y+bottom)/2
  let left:number,top:number
  if(vw-right>=b.width+44){left=right+38;top=clamp(cy-b.height/2,pad,vh-b.height-pad)}
  else if(x>=b.width+44){left=x-b.width-38;top=clamp(cy-b.height/2,pad,vh-b.height-pad)}
  else if(vh-bottom>=b.height+44){left=clamp(cx-b.width/2,pad,vw-b.width-pad);top=bottom+38}
  else if(y>=b.height+44){left=clamp(cx-b.width/2,pad,vw-b.width-pad);top=y-b.height-38}
  else {left=clamp(cx-b.width/2,pad,vw-b.width-pad);top=cy<vh/2?vh-b.height-pad:pad}
  card.style.left=left+'px';card.style.top=top+'px'
  const ccx=left+b.width/2,ccy=top+b.height/2
  const sx=clamp(cx,left,left+b.width),sy=clamp(cy,top,top+b.height)
  const ex=clamp(ccx,x,right),ey=clamp(ccy,y,bottom)
  const dx=ex-sx,dy=ey-sy,d=Math.hypot(dx,dy)
  if(d<22){arrow.setAttribute('hidden','');return}
  arrow.removeAttribute('hidden')
  arrow.setAttribute('viewBox','0 0 '+vw+' '+vh)
  const ux=dx/d,uy=dy/d,curve=Math.min(24,d*.22)
  const mx=(sx+ex)/2-uy*curve,my=(sy+ey)/2+ux*curve
  const path='M '+sx+' '+sy+' Q '+mx+' '+my+' '+ex+' '+ey
  stroke.setAttribute('d',path);echo.setAttribute('d',path)
  const length=stroke.getTotalLength();arrow.style.setProperty('--brush-length',String(length+2))
  const ax=ex-mx,ay=ey-my,a=Math.hypot(ax,ay)||1,tx=ax/a,ty=ay/a
  head.setAttribute('d','M '+(ex-tx*13-ty*7)+' '+(ey-ty*13+tx*7)+' L '+ex+' '+ey+' L '+(ex-tx*13+ty*7)+' '+(ey-ty*13-tx*7))
 }
 function schedule(){if(queued)return;queued=true;frame=requestAnimationFrame(()=>{queued=false;layout()})}
 function render(){
  card.classList.toggle('tour-welcome',step<0)
  if(step<0){title.textContent='Welcome to BriefReady';body.textContent='Take a quick walkthrough with your guide, or skip and get straight to work. You can always find it again under Help.';count.textContent='About one minute';next.textContent='Walkthrough';back.hidden=true;progress.hidden=true;skip.textContent='Skip';layout();next.focus({preventScroll:true});return}
  const s=steps[step];title.textContent=s.title;body.textContent=s.body;count.textContent='Step '+number()+' of '+total();back.hidden=step===0;skip.textContent='Skip tour';next.textContent=page==='landing'&&step===steps.length-1?'Continue to workspace':step===steps.length-1?'Finish':'Next';progress.hidden=false
  get('.tour-progress span').style.width=(number()/total()*100)+'%'
  const target=resolveTarget(s.target)
  // Move the actual page, never invoke any of its controls or AI actions.
  if(target)target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
  layout()
  if(!motion.matches){arrow.classList.remove('tour-draw');void arrow.getBoundingClientRect();arrow.classList.add('tour-draw')}
  next.focus({preventScroll:true})
  schedule()
 }
 function open(start:boolean,continuation=false){
  if(visible()||document.querySelector('dialog[open]'))return
  previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null
  fromLanding=continuation;step=start?0:-1
  dialog.showModal();if(start)acknowledgeTour();else markWelcome();render()
 }
 next.addEventListener('click',()=>{
  if(step<0){acknowledgeTour();step=0;render();return}
  if(step<steps.length-1){step++;render();return}
  if(page==='landing'){markSeen();location.assign('/workspace.html?guest=1&tour=continue');return}
  finish()
 })
 back.addEventListener('click',()=>{if(step>0){step--;render()}})
 skip.addEventListener('click',finish);get('.tour-close').addEventListener('click',finish)
 dialog.addEventListener('cancel',e=>{e.preventDefault();finish()})
 dialog.addEventListener('close',()=>{spot.hidden=true;arrow.setAttribute('hidden','');previousFocus?.focus({preventScroll:true})})
 help.addEventListener('click',()=>open(true))
 window.addEventListener('resize',schedule,{passive:true})
 window.addEventListener('scroll',schedule,{passive:true})
 if(incoming){open(true,true)}
 else if(!readSeen()){
  help.classList.add('help-first-visit')
  if(!readWelcome())open(false)
 }
}
