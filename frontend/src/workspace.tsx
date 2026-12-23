import { createRoot } from 'react-dom/client'
import { getUser, signOut, historyRequest, type HistoryRow } from './auth'
import { extractFile, fixGrammar, rewrite, getBrief, transcribe, type BriefResponse } from './api'
import type { Tone } from './BriefToolbar'
import mascot from './assets/mascot.png'
import Clarifications from './Clarifications'

const guest = new URLSearchParams(location.search).get('guest')==='1'
const user = guest ? null : await getUser().catch(() => null)
if (!guest && !user) { location.replace('/auth.html'); throw new Error('Sign-in required') }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const request = $<HTMLTextAreaElement>('request-input')
const editor = $('editable-brief')
const list = $('requirements-list')
const toggle = $('friendly-mode-toggle')
const generate = $<HTMLButtonElement>('btn-generate')
const file = $<HTMLInputElement>('file-input')

// keep one row and one question card as templates, then remove the demo content
const row = list.querySelector('li')!.cloneNode(true) as HTMLElement
const count = list.previousElementSibling?.querySelector('span:last-child')
const questionBox = $('clarification-panel').querySelector<HTMLElement>('.space-y-gutter-sm')!
const card = questionBox.firstElementChild!.cloneNode(true) as HTMLElement

let result: BriefResponse | null = null
let answers: Record<string, string> = {}
let context = ''
let edited = false
let friendly = false
let popup = false
let busy = false
let version = 0
let approved: Record<string,string> = {}
let reviewedContext = ''
let previous: {result:BriefResponse|null; text:string; approved:Record<string,string>; context:string}|null = null
const rememberUndo = () => { previous={result,text:editor.innerText,approved:{...approved},context:reviewedContext} }

const root = createRoot(document.body.appendChild(document.createElement('div')))

const say = (text: string) => { $('friendly-comment').textContent = text }
function coach(){
  if(!result){say('Ready when you are. Start with a goal, a deliverable and any constraints you already know.');return}
  const high=result.questions.filter(q=>q.priority==='high').length
  const confirmed=result.requirements.filter(r=>r.status==='confirmed').length
  say(confirmed+' confirmed · '+result.questions.length+' open. '+(high?'Start with the '+high+' high-priority question(s). ':result.questions.length?'Answer what you know; skip the rest. ':'Review the quotes, then save or export. ')+'No guessing needed.')
}
const fail = (e: unknown) => {
  $('request-error-text').textContent = e instanceof Error ? e.message : 'Something went wrong.'
  $('request-error-banner').hidden = false
  if(friendly)say('Your current brief is safe. Read the message beside the request before retrying.')
}
const words = () => {
  const n = editor.innerText.match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu)?.length ?? 0
  $('word-count').textContent = `${n} ${n === 1 ? 'word' : 'words'}`
}

const answered = () => Object.entries(answers).filter(([, a]) => a.trim())
const labelButton = () => {
  $('answer-btn-label').textContent = answered().length ? 'Update brief' : 'Answer questions'
  $<HTMLButtonElement>('btn-answer-questions').disabled = busy || !result?.questions.length
}

function renderPopup() {
  root.render(popup && result?.questions.length ? (
    <Clarifications key={version} questions={result.questions} friendly={friendly} answers={answers}
      onChange={(q, a) => { answers = { ...answers, [q]: a }; renderQuestions(); renderPopup() }}
      onSubmit={() => { popup = false; renderPopup(); run('refine') }}
      onClose={() => { popup = false; renderPopup() }} />
  ) : null)
}

function renderQuestions() {
  const questions = result?.questions ?? []
  if (questionBox.dataset.version !== String(version)) {
    questionBox.dataset.version = String(version)
    questionBox.replaceChildren(...questions.map((q, i) => {
      const el = card.cloneNode(true) as HTMLElement
      const label = el.querySelector('label')!
      const input = el.querySelector('input')!
      input.id = label.htmlFor = `q-${i}`
      input.type = q.field_type === 'choice' ? 'text' : q.field_type
      input.placeholder = q.choices?.join(' / ') ?? 'Your answer (optional)'
      input.maxLength = 2000
      label.textContent = `${i + 1}. [${q.priority}] ${q.question}`
      input.oninput = () => { answers[q.question] = input.value; labelButton() }
      if (q.choices?.length) {
        const options = document.createElement('datalist')
        options.id = `list-${i}`
        options.append(...q.choices.map((c) => new Option(c)))
        input.setAttribute('list', options.id)
        el.append(options)
      }
      return el
    }))
  }
  questionBox.querySelectorAll('input').forEach((input, i) => { input.value = answers[questions[i].question] ?? '' })
  $('clarification-status').textContent = `${questions.length} open`
  labelButton()
}

function renderResult() {
  editor.replaceChildren(...(result?.brief.split(/\n{2,}/) ?? []).map((text) => {
    const p = document.createElement('p')
    p.className = 'whitespace-pre-wrap'
    p.textContent = text
    return p
  }))
  const styles = {
    confirmed: ['bg-success-container text-on-success-container', 'check_circle'],
    unclear: ['bg-warning-container text-on-warning-container', 'help'],
    missing: ['bg-light-error-container text-light-on-error-container', 'error'],
  }
  list.replaceChildren(...(result?.requirements ?? []).map((r) => {
    const li = row.cloneNode(true) as HTMLElement
    const [text, badge] = Array.from(li.children) as HTMLElement[]
    const [color, icon] = styles[r.status]
    text.textContent = r.description
    if (r.quote) { const quote=document.createElement('small'); quote.className='block text-xs opacity-80'; quote.textContent='“'+r.quote+'”'+(r.source?' ('+r.source+')':''); text.append(quote) }
    badge.className = `shrink-0 inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-sm ${color}`
    badge.children[0].textContent = icon
    badge.children[1].textContent = r.status[0].toUpperCase() + r.status.slice(1)
    return li
  }))
  const c=result?.requirements.filter(r=>r.status==='confirmed').length??0
  const u=result?.requirements.filter(r=>r.status==='unclear').length??0
  const m=result?.requirements.filter(r=>r.status==='missing').length??0
  $('review-summary').textContent=result?c+' confirmed · '+u+' unclear · '+m+' missing':'Start a brief to see its status.'
  if(friendly)coach()
  if (count) count.textContent = `${result?.requirements.length ?? 0} items`
  $('deliverables').replaceChildren(...(result?.checklist??[]).map(t=>{const li=document.createElement('li');li.textContent=t;return li}))
  $('length-warning').textContent=result?.exceeds_word_limit?'The generated brief exceeds your selected word limit. Review or edit it.':''
  words()
  renderQuestions()
}

async function run(path: 'analyze' | 'refine') {
  if (busy) return
  const source = path === 'refine' ? result!.original_request : request.value.trim() || (context && 'See the attached file.')
  if (!source) return fail(new Error('Enter a request or attach a file before generating a brief.'))
  if(path==='refine' && (!answered().length || !confirm('Send these answers to the AI and regenerate your brief?'))) return
  const nextApproved={...approved,...Object.fromEntries(answered())}
  if(path==='refine' && Object.keys(nextApproved).length>20) return fail(new Error('Maximum 20 clarification answers per brief.'))
  if (path === 'analyze' && edited && !confirm('This will replace your edits. Continue?')) return
  busy = generate.disabled = true
  $('request-error-banner').hidden = true
  $('generate-spinner').hidden = false
  $('generate-label').textContent = 'Generating...'
  labelButton()
  say('Sharpening up your brief…')
  try {
    const chosen = Number({ short: 100, standard: 250, detailed: 500 }[$<HTMLSelectElement>('select-length').value] ?? 250)
    const data = await getBrief(path, {
      request: source,
      attachment_context: path==='refine'?reviewedContext:context,
      preferences: { tone: $<HTMLSelectElement>('select-tone').value as Tone, word_limit: chosen, friendly },
      ...(path === 'refine' && { answers: Object.entries(nextApproved).map(([question, answer]) => ({ question, answer })), consent_to_update: true }),
    })
    const lost = path === 'refine' && result!.requirements.some((r) => r.status === 'confirmed' &&
      !data.requirements.some((n) => n.status === 'confirmed' && n.description === r.description))
    if (!(lost || (path === 'refine' && edited)) || confirm(`Replace your current brief with this?\n\n${data.brief}`)) {
      rememberUndo()
      result = data
      if(path==='refine') { approved=nextApproved; answers={} } else { approved={}; reviewedContext=context }
      edited = false
      version++
      if (path === 'analyze') { answers = {}; popup = true }
      renderResult()
      renderPopup()
    }
    if(friendly)coach()
  } catch (e) {
    fail(e)
    // Keep the helpful error coaching message visible.
  } finally {
    busy = generate.disabled = false
    $('generate-spinner').hidden = true
    $('generate-label').textContent = 'Generate brief'
    labelButton()
  }
}

toggle.onclick = () => {
  friendly = !friendly
  toggle.setAttribute('aria-checked', String(friendly))
  for (const c of ['bg-light-surface-container-high', 'border-light-outline']) toggle.classList.toggle(c, !friendly)
  for (const c of ['bg-light-primary', 'border-light-primary']) toggle.classList.toggle(c, friendly)
  const thumb = $('friendly-mode-thumb').classList
  thumb.toggle('translate-x-0.5', !friendly)
  thumb.toggle('bg-light-on-surface-variant', !friendly)
  thumb.toggle('translate-x-4', friendly)
  thumb.toggle('bg-light-on-primary', friendly)
  $('friendly-assistant-bar').hidden = !friendly
  if(friendly)coach()
  renderPopup()
}

generate.onclick = () => run('analyze')
$('btn-answer-questions').onclick = () => {
  if (answered().length) return run('refine')
  popup = true
  renderPopup()
}
editor.oninput = () => { edited = true; words() }
editor.addEventListener('paste',event=>{
  event.preventDefault()
  const text=event.clipboardData?.getData('text/plain')??''
  document.execCommand('insertText',false,text)
})
editor.addEventListener('drop',event=>event.preventDefault())

$('btn-clear').onclick = () => {
  if (busy) return
  rememberUndo()
  request.value = context = file.value = reviewedContext = ''
  approved={}
  result = null
  answers = {}
  edited = popup = false
  version++
  $('attachment-pill').hidden = $('request-error-banner').hidden = true
  renderResult()
  renderPopup()
}

$('btn-attach').onclick = () => file.click()
$('btn-remove-attachment').onclick = () => { context = file.value = ''; $('attachment-pill').hidden = true }
file.onchange = async () => {
  const chosen = file.files?.[0]
  if (!chosen) return
  try {
    if (chosen.size > 3 * 1024 * 1024) throw new Error('Files must be 3 MB or smaller.')
    const data = await extractFile(chosen)
    if (!confirm(`Use this text from the file?${data.truncated ? ' (shortened)' : ''}\n\n${data.context.slice(0, 1000)}`)) return
    context = data.context
    $('attachment-name').textContent = chosen.name
    $('attachment-pill').hidden = false
  } catch (e) { fail(e) } finally { file.value = '' }
}

$('btn-grammar').onclick = async () => {
  const before = request.value
  if (!before.trim()) return
  try {
    const { text } = await fixGrammar(before)
    if (request.value === before && confirm(`Use this version?\n\n${text}`)) request.value = text
  } catch (e) { fail(e) }
}

let recorder: MediaRecorder | null = null
$('btn-voice').onclick = async () => {
  if (recorder?.state === 'recording') return recorder.stop()
  if (!confirm('Your recording will be sent to a cloud service to be transcribed. Click the button again to stop. Continue?')) return
  const label = $('btn-voice').querySelector('span:last-child')!
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const rec = (recorder = new MediaRecorder(stream))
    const chunks: Blob[] = []
    const timer = setTimeout(() => rec.state === 'recording' && rec.stop(), 60000)
    rec.ondataavailable = (e) => chunks.push(e.data)
    rec.onstop = async () => {
      clearTimeout(timer)
      stream.getTracks().forEach((t) => t.stop())
      label.textContent = 'Voice typing'
      try {
        const text = await transcribe(new Blob(chunks, { type: rec.mimeType }))
        if(confirm('Use this transcript?\n\n'+text)) request.value = `${request.value} ${text}`.trim().slice(0,12000)
      } catch (e) { fail(e) }
    }
    rec.start()
    label.textContent = 'Stop recording'
  } catch { fail(new Error('Microphone unavailable. Type instead.')) }
}

$('btn-read-aloud').onclick = () => {
  if (speechSynthesis.speaking) return speechSynthesis.cancel()
  speechSynthesis.speak(new SpeechSynthesisUtterance(editor.innerText))
}
$('btn-copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(editor.innerText)
    $('copy-toast').hidden = false
    setTimeout(() => { $('copy-toast').hidden = true }, 1600)
  } catch { fail(new Error('Copy failed.')) }
}

request.value = ''
renderResult()
coach()
$('friendly-assistant-bar').querySelector('svg')!.parentElement!.replaceWith(
  Object.assign(document.createElement('img'), {
    src: mascot,
    alt: 'Pencil mascot',
    className: 'w-14 h-14 object-contain shrink-0 rounded bg-white',
  }),
)

$('account-label').textContent=guest?'Guest trial · 5 AI requests/day per network · Text only':'Signed in as '+user?.email
$('btn-signout').onclick=async()=>{if(busy)return;if(!guest)await signOut();location.replace('/auth.html')}
if(guest){
  $('btn-signout').textContent='Sign in / Create account'
  request.maxLength=4000
  for(const id of ['btn-history','btn-save','btn-attach','btn-grammar','btn-voice','btn-humanize']){
    const b=$<HTMLButtonElement>(id);b.disabled=true;b.title='Sign in to unlock this feature'
  }
}
$('btn-theme').onclick=()=>{const dark=document.documentElement.classList.toggle('dark');$('btn-theme').textContent=dark?'Light mode':'Dark mode'}
$('btn-humanize').onclick=async()=>{
  if(busy||!editor.innerText.trim())return
  busy=generate.disabled=true;labelButton()
  const before=editor.innerText
  try{const data=await rewrite(before,'humanize')
    if(editor.innerText===before&&confirm('Use this rewritten brief?\n\n'+data.text)){rememberUndo();editor.textContent=data.text;edited=true;words()}
  }catch(e){fail(e)}finally{busy=generate.disabled=false;labelButton()}
}
$('btn-undo').onclick=()=>{if(busy||!previous)return;const old=previous;previous=null;result=old.result;approved=old.approved;context=reviewedContext=old.context;answers={};popup=false;version++;renderResult();editor.textContent=old.text;request.value=result?.original_request??'';edited=true;words();renderPopup()}
$('btn-export').onclick=()=>{
  if(!editor.innerText.trim())return
  const text=editor.innerText+'\n\nChecklist:\n'+(result?.checklist??[]).map(t=>'- '+t).join('\n')+'\n\nOpen questions:\n'+(result?.questions??[]).map(q=>'['+q.priority+'] '+q.question).join('\n')
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='briefready.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
$('btn-copy-questions').onclick=async()=>{try{await navigator.clipboard.writeText((result?.questions??[]).map(q=>'['+q.priority+'] '+q.question).join('\n'))}catch(e){fail(e)}}
const dialog=$<HTMLDialogElement>('history-dialog')
const sidebarStatus=$('sidebar-status')
let historyLoading=false
let historyDeleting=false
const historyQuery='?select=id,original_request,brief,review,created_at&order=created_at.desc&limit=50'
function historyNotice(text:string){sidebarStatus.textContent=text}
function openSaved(item:HistoryRow){
  if(busy){historyNotice('A brief is being processed. Try again when it finishes.');return}
  if((request.value.trim()||editor.innerText.trim())&&!confirm('Open this saved brief and replace the current workspace?'))return
  const review=item.review as unknown as {result?:BriefResponse;approved?:Record<string,string>;context?:string}
  rememberUndo();result=review?.result??null;approved=review?.approved??{};context=reviewedContext=review?.context??'';answers={};popup=false;version++
  request.value=item.original_request;renderResult();editor.textContent=item.brief;edited=true;words();renderPopup()
  $('attachment-pill').hidden=true
  $('request-error-banner').hidden=true
  if(dialog.open)dialog.close()
  historyNotice('Saved brief opened.')
  request.focus({preventScroll:true})
}
async function deleteSaved(item:HistoryRow,button:HTMLButtonElement){
  if(guest||historyDeleting||historyLoading){historyNotice('History is busy. Please try again.');return}
  if(!confirm('Permanently delete this saved brief? Your current editor will not be cleared.'))return
  historyDeleting=true;button.disabled=true;button.textContent='Deleting…'
  historyNotice('Deleting saved brief…')
  try{
    const deleted=await historyRequest('DELETE','?id=eq.'+encodeURIComponent(item.id))
    if(!deleted.some(row=>row.id===item.id))throw new Error('The saved brief could not be confirmed as deleted. Refresh history and try again.')
    await refreshSidebar()
    if(dialog.open)await showHistory()
    historyNotice('Saved brief deleted.')
  }catch(e){
    historyNotice(e instanceof Error?e.message:'Could not delete saved brief.')
    if(dialog.open)$('history-status').textContent=sidebarStatus.textContent
  }finally{historyDeleting=false;button.disabled=false;button.textContent='Delete'}
}
function savedEntry(item:HistoryRow,sidebar:boolean){
  const entry=document.createElement('div');entry.className=sidebar?'sidebar-entry':'border rounded p-3 space-y-2'
  const title=document.createElement('div');title.className='saved-brief-title';title.textContent=item.original_request.slice(0,sidebar?80:100)
  const date=document.createElement('small');date.textContent=new Date(item.created_at).toLocaleDateString()
  const actions=document.createElement('div');actions.className='saved-brief-actions'
  const open=document.createElement('button');open.type='button';open.className='season-secondary';open.textContent='Open';open.onclick=()=>openSaved(item)
  const del=document.createElement('button');del.type='button';del.className='saved-brief-delete';del.textContent='Delete';del.onclick=()=>void deleteSaved(item,del)
  actions.append(open,del);entry.append(title,date,actions);return entry
}
async function refreshSidebar(){
  const box=$('sidebar-items'),refresh=$<HTMLButtonElement>('sidebar-refresh')
  if(guest){box.textContent='Sign in to save and reopen briefs.';refresh.disabled=true;return}
  if(historyLoading)return
  historyLoading=true;refresh.disabled=true;refresh.textContent='Refreshing…';box.setAttribute('aria-busy','true')
  historyNotice('Loading saved briefs…')
  try{
    const rows=await historyRequest('GET',historyQuery)
    $('sidebar-count').textContent=String(rows.length)
    box.replaceChildren(...rows.map(item=>savedEntry(item,true)))
    if(!rows.length)box.textContent='No saved briefs yet.'
    historyNotice('History up to date.')
  }catch(e){historyNotice(e instanceof Error?e.message:'History unavailable. Refresh to retry.')}
  finally{historyLoading=false;refresh.disabled=false;refresh.textContent='Refresh history';box.removeAttribute('aria-busy')}
}
$('sidebar-refresh').onclick=()=>void refreshSidebar()
$('btn-new-brief').onclick=()=>{
  if(busy){historyNotice('A brief is being processed. Try again when it finishes.');return}
  if((request.value.trim()||editor.innerText.trim())&&!confirm('Start a new brief? Export or save your current work first if needed.'))return
  $('btn-clear').click()
  historyNotice('New brief ready. Enter your request.')
  request.focus()
}
$('btn-close-history').onclick=()=>dialog.close()
async function showHistory(){
  const items=$('history-items');items.textContent='Loading…';$('history-status').textContent=''
  if(!dialog.open)dialog.showModal()
  try{
    const rows=await historyRequest('GET',historyQuery)
    items.replaceChildren(...rows.map(item=>savedEntry(item,false)))
    if(!rows.length)items.textContent='No saved briefs yet.'
  }catch(e){items.textContent=e instanceof Error?e.message:'Could not load history.'}
}
$('btn-history').onclick=()=>{if(!busy)void showHistory();else historyNotice('A brief is being processed. Try again when it finishes.')}
$('btn-save').onclick=async()=>{
  if(busy||!result||!editor.innerText.trim())return
  if(!confirm('Save this request, brief and approved context to your private history?'))return
  busy=generate.disabled=true;labelButton()
  try{const rows=await historyRequest('POST','',{original_request:result.original_request,brief:editor.innerText,review:{result,approved,context:reviewedContext}})
    if(!rows.length)throw new Error('Save could not be confirmed.')
    alert('Brief saved.');void refreshSidebar()}catch(e){fail(e)}finally{busy=generate.disabled=false;labelButton()}
}
document.body.style.visibility='visible'
void refreshSidebar()
