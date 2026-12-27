import type { BriefResponse } from './api'
type Requirement=BriefResponse['requirements'][number]
const key=(r:Requirement)=>r.description.trim().replace(/\s+/g,' ').toLowerCase()
export function compareConfirmed(before:BriefResponse,after:BriefResponse){
 const old=before.requirements.filter(r=>r.status==='confirmed'),next=after.requirements.filter(r=>r.status==='confirmed')
 return {
  removed:old.filter(r=>!next.some(n=>key(n)===key(r)&&n.quote===r.quote&&n.source===r.source)),
  added:next.filter(r=>!old.some(n=>key(n)===key(r)&&n.quote===r.quote&&n.source===r.source)),
 }
}
export function reviewChanges(before:BriefResponse,after:BriefResponse,edited:boolean):Promise<boolean>{
 const changes=compareConfirmed(before,after)
 const kindChanged=(before.output_kind??'project')!==(after.output_kind??'project')
 if(!kindChanged&&!changes.removed.length&&!changes.added.length&&!after.integrity_issues?.length&&!edited)return Promise.resolve(true)
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog');dialog.className='integrity-dialog';dialog.setAttribute('aria-label','Review requirement changes')
  const title=document.createElement('h2');title.textContent='Review requirement changes';dialog.append(title)
  const intro=document.createElement('p');intro.textContent='Check the differences before replacing your current brief. Reworded requirements may appear as removed and added.';dialog.append(intro)
  function section(label:string,items:string[]){if(!items.length)return;const h=document.createElement('h3');h.textContent=label;const list=document.createElement('ul');for(const item of items){const li=document.createElement('li');li.textContent=item;list.append(li)}dialog.append(h,list)}
  section('Previously confirmed — changed or absent',changes.removed.map(r=>r.description+' — “'+r.quote+'”'))
  section('Newly confirmed',changes.added.map(r=>r.description+' — “'+r.quote+'”'))
  section('Possible conflicts', (after.integrity_issues??[]).map(i=>i.message+' '+i.evidence.join(' / ')))
  if(kindChanged)section('Output format changed', ['Review the switch from '+(before.output_kind??'project')+' to '+(after.output_kind??'project')+' before applying.'])
  if(edited)section('Manual edits',['Applying this revision replaces the current edited brief.'])
  const buttons=document.createElement('div');buttons.className='integrity-actions'
  for(const [label,value] of [['Keep current brief',false],['Apply reviewed revision',true]] as const){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{dialog.close(value?'apply':'keep')};buttons.append(b)}
  dialog.append(buttons);document.body.append(dialog);dialog.addEventListener('close',()=>{const approved=dialog.returnValue==='apply';dialog.remove();resolve(approved)},{once:true});dialog.showModal()
 })
}
