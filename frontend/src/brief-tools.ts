import type { HistoryRow } from './auth'
import { isMessageOutput, type BriefResponse } from './api'
const storage='briefready.public-history.v1'
export async function localHistory(method='GET',query='',body?:unknown):Promise<HistoryRow[]>{
 const rows:HistoryRow[]=JSON.parse(localStorage.getItem(storage)??'[]')
 if(!Array.isArray(rows))throw new Error('Local history could not be read.')
 if(method==='GET')return rows
 const id=new URLSearchParams(query).get('id')?.slice(3)
 let changed:HistoryRow[]=[],next=rows
 if(method==='POST'){const row={...(body as Omit<HistoryRow,'id'|'created_at'>),id:crypto.randomUUID(),created_at:new Date().toISOString()};changed=[row];next=[row,...rows]}
 else if(method==='PATCH'){next=rows.map(r=>{if(r.id!==id)return r;const updated={...r,...(body as Partial<HistoryRow>),id:r.id};changed.push(updated);return updated})}
 else if(method==='DELETE'){changed=rows.filter(r=>r.id===id);next=rows.filter(r=>r.id!==id)}
 else throw new Error('Unsupported history action.')
 if(next.length>50)throw new Error('Local history is full. Export and delete an old brief.')
 localStorage.setItem(storage,JSON.stringify(next));return changed
}
export function briefText(el:HTMLElement):string{return el.innerText.replace(/\r\n?/g,'\n')}
export function showBrief(el:HTMLElement,text:string){el.textContent=text.replace(/\r\n?/g,'\n')}
export async function copyText(text:string):Promise<boolean>{
 try{await navigator.clipboard.writeText(text);return true}catch{
  const field=document.createElement('textarea');field.value=text;field.style.position='fixed';field.style.opacity='0';field.style.left='0';field.style.top='0';const focus=document.activeElement as HTMLElement|null
  document.body.append(field);field.select();try{return document.execCommand('copy')}catch{return false}finally{field.remove();focus?.focus({preventScroll:true})}
 }
}
export function protectedFacts(before:string,after:string):boolean{
 const tokens=(s:string)=>(s.toLowerCase().match(/\d[\d,.\/:-]*|\b(?:not|never|without|only|exclude|missing|unclear|to be confirmed)\b/g)??[]).sort().join('|')
 return !!after.trim()&&tokens(before)===tokens(after)
}
export function formatExport(text:string,result:BriefResponse|null,approved:Record<string,string>):string{
 if(isMessageOutput(result))return text+'\n'
 const section=(title:string,content:string)=>title+'\n'+'─'.repeat(title.length)+'\n'+(content.trim()||'None recorded.')+'\n\n'
 return 'BRIEFREADY | PROJECT BRIEF\n'+'═'.repeat(40)+'\nExported '+new Date().toISOString().slice(0,10)+'\nReview before sharing.\n\n'+
 section('01  PROJECT BRIEF',text)+
 section('02  DELIVERABLES CHECKLIST',(result?.checklist??[]).map(t=>'[ ] '+t).join('\n'))+
 section('03  REQUIREMENTS & EVIDENCE',(result?.requirements??[]).map(r=>'['+r.status.toUpperCase()+'] '+r.description+(r.quote?'\n    Evidence: “'+r.quote+'” ('+(r.source??'input')+')':'')).join('\n\n'))+
 section('04  OPEN QUESTIONS',(result?.questions??[]).map((q,i)=>(i+1)+'. ['+q.priority.toUpperCase()+'] '+q.question).join('\n'))+
 section('05  APPROVED CLARIFICATIONS',Object.entries(approved).map(([q,a])=>q+'\n    '+a).join('\n\n'))+
 'End of brief.\n'
}
