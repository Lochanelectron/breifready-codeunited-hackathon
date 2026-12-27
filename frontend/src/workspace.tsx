import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import { getUser, signOut, historyRequest as cloudHistory, type HistoryRow } from './auth'
import { extractFile, fixGrammar, rewrite, getBrief, transcribe, type BriefResponse , isMessageOutput } from './api'
import type { Tone } from './BriefToolbar'
import Clarifications from './Clarifications'
import { initWalkthrough } from './walkthrough'
import { reviewChanges } from './integrity'
import { revisionFields, showVersions, type RevisionFields, type Snapshot } from './versions'
import { localHistory, briefText, showBrief, copyText, formatExport, protectedFacts } from './brief-tools'

const user = new URLSearchParams(location.search).get('guest')==='1' ? null : await getUser().catch(() => null)
const guest = !user
if(guest){const u=new URL(location.href);u.searchParams.set('guest','1');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}
const historyRequest = guest ? localHistory : cloudHistory
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const request = $<HTMLTextAreaElement>('request-input')
const editor = $('editable-brief')
const list = $('requirements-list')
const themeToggle = $('dark-mode-toggle')
const generate = $<HTMLButtonElement>('btn-generate')
const file = $<HTMLInputElement>('file-input')

// keep one row and one question card as templates, then remove the demo content
const row = list.querySelector('li')!.cloneNode(true) as HTMLElement
const count = $('req-count')
const questionBox = $('clarification-panel').querySelector<HTMLElement>('.space-y-gutter-sm')!
const card = questionBox.firstElementChild!.cloneNode(true) as HTMLElement

type SavedReview = RevisionFields & {
  result?: BriefResponse
  approved?: Record<string,string>
  context?: string
  pinned?: boolean
  pinned_at?: string | null
}

type UndoSnapshot = {
  result: BriefResponse | null
  text: string
  approved: Record<string,string>
  context: string
  requestText: string
  pendingAnswers: Record<string,string>
  activeBriefId: string | null
  activePinned: boolean
  activePinnedAt: string | null
}

let result: BriefResponse | null = null
let answers: Record<string, string> = {}
let context = ''
let edited = false
let popup = false
let busy = false
let version = 0
let approved: Record<string,string> = {}
let reviewedContext = ''
let activeBriefId: string | null = null
let activePinned = false
let activePinnedAt: string | null = null
let previous: UndoSnapshot | null = null
const undoStack: UndoSnapshot[]=[]
let historyRows: HistoryRow[] = []
let autoSaveTimer: number | null = null
let savingBrief = false
let saveQueued = false
let dirty = false
let autoSaveSuppressed = false

const rememberUndo = () => {
  previous = {
    result,
    text: briefText(editor),
    requestText:request.value,pendingAnswers:{...answers},
    approved: { ...approved },
    context: reviewedContext,
    activeBriefId,
    activePinned,
    activePinnedAt,
  }
  undoStack.push(previous);if(undoStack.length>20)undoStack.shift()
}

const cancelAutoSave = () => {
  if (autoSaveTimer !== null) {
    window.clearTimeout(autoSaveTimer)
    autoSaveTimer = null
  }
}

const isPinned = (item: HistoryRow): boolean => Boolean((item.review as SavedReview | null)?.pinned)
const getPinnedAt = (item: HistoryRow): string | null => {
  const value = (item.review as SavedReview | null)?.pinned_at
  return typeof value === 'string' && value ? value : null
}
const sortHistory = (rows: HistoryRow[]): HistoryRow[] =>
  [...rows].sort((a, b) => {
    const aPinned = isPinned(a)
    const bPinned = isPinned(b)
    if (aPinned !== bPinned) return aPinned ? -1 : 1
    if (aPinned && bPinned) {
      const aTime = Date.parse(getPinnedAt(a) ?? a.created_at) || 0
      const bTime = Date.parse(getPinnedAt(b) ?? b.created_at) || 0
      if (aTime !== bTime) return bTime - aTime
    }
    return (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0)
  })

const root = createRoot(document.body.appendChild(document.createElement('div')))

const fail = (e: unknown) => {
  $('request-error-text').textContent = e instanceof Error ? e.message : 'Something went wrong.'
  $('request-error-banner').hidden = false
}
const words = () => {
  const n = briefText(editor).match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu)?.length ?? 0
  $('word-count').textContent = `${n} ${n === 1 ? 'word' : 'words'}`
}

const answered = () => Object.entries(answers).filter(([, a]) => a.trim())
const labelButton = () => {
  $('answer-btn-label').textContent = answered().length ? 'Update brief' : 'Answer questions'
  $<HTMLButtonElement>('btn-answer-questions').disabled = busy || !result?.questions.length
}

function renderPopup() {
  root.render(popup && result?.questions.length ? (
    <Clarifications key={version} questions={result.questions} answers={answers}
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
      const meta = document.createElement('div')
      meta.className = 'q-meta'
      const pill = document.createElement('span')
      pill.className = `q-priority-pill ${q.priority}`
      pill.textContent = q.priority==='high'?'Essential decision':q.priority==='low'?'Optional detail':'Additional detail'
      const idx = document.createElement('span')
      idx.className = 'q-index'
      idx.textContent = `Q${i + 1} of ${questions.length}`
      meta.append(pill, idx)
      el.insertBefore(meta, label)
      label.textContent = q.question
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
  lastEditAt=0
  showBrief(editor,result?.brief??'')
  const isMessage = isMessageOutput(result)
  $('brief-panel').dataset.outputKind = isMessage ? 'message' : 'project'
  $('panel-brief-title').textContent = isMessage ? 'Generated message' : 'Generated brief'
  editor.setAttribute('aria-label',isMessage?'Editable message':'Editable technical brief')
  const copyLabel=$('btn-copy').querySelector('span:last-child')
  if(copyLabel)copyLabel.textContent=isMessage?'Copy message':'Copy brief'
  const styles = {
    confirmed: ['bg-success-container text-on-success-container', 'check_circle'],
    unclear: ['bg-warning-container text-on-warning-container', 'help'],
    missing: ['bg-light-error-container text-light-on-error-container', 'error'],
  }
  list.replaceChildren(...(result?.requirements ?? []).map((r) => {
    const li = row.cloneNode(true) as HTMLElement
    li.dataset.status = r.status
    const [text, badge] = Array.from(li.children) as HTMLElement[]
    const [color, icon] = styles[r.status]
    text.textContent = r.description
    if (r.quote) { const quote=document.createElement('small'); quote.className='block text-xs opacity-80'; quote.textContent='“'+r.quote+'”'+(r.source?' ('+r.source+')':''); text.append(quote) }
    badge.className = `shrink-0 inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-sm ${color}`
    const glyph=document.createElement('span');glyph.className='material-symbols-outlined';glyph.setAttribute('aria-hidden','true');glyph.textContent=icon
    const label=document.createElement('span');label.textContent=r.status[0].toUpperCase()+r.status.slice(1)
    badge.replaceChildren(glyph,label)
    return li
  }))
  const conflicts=$('integrity-issues')
  conflicts.replaceChildren()
  const issues=result?.integrity_issues??[]
  conflicts.hidden=!issues.length
  if(issues.length){const h=document.createElement('h3');h.textContent='Possible conflicts · review required';conflicts.append(h);for(const issue of issues){const p=document.createElement('p');p.textContent=issue.message;const q=document.createElement('small');q.textContent=issue.evidence.map(s=>'“'+s+'”').join(' ↔ ');conflicts.append(p,q)}}
  const summary=$('readiness-explanation')
  summary.replaceChildren()
  const readiness=result?.readiness
  summary.hidden=!readiness&&!isMessage
  if(isMessage){
    const title=document.createElement('strong');title.textContent='Message draft'
    const note=document.createElement('p');note.textContent='Review the wording before sharing. Project requirements and readiness do not apply to this message.'
    summary.append(title,note)
    if(result?.message_notice){const warning=document.createElement('p');warning.setAttribute('role','status');warning.textContent=result.message_notice;summary.append(warning)}
  }else if(readiness){
    const title=document.createElement('strong')
    title.textContent={needs_decisions:'Decisions needed before sharing',review_recommended:'Review remaining details',ready_for_review:'Ready for human review'}[readiness.state]
    const counts=document.createElement('p');counts.textContent=readiness.essential_open+' essential · '+readiness.optional_open+' additional decisions open'
    const details=document.createElement('ul')
    for(const reason of readiness.reasons){const li=document.createElement('li');li.textContent=reason;details.append(li)}
    summary.append(title,counts,details)
  }
  const c=result?.requirements.filter(r=>r.status==='confirmed').length??0
  const u=result?.requirements.filter(r=>r.status==='unclear').length??0
  const m=result?.requirements.filter(r=>r.status==='missing').length??0
  $('review-summary').textContent=isMessage?'Message draft · review wording':result?c+' confirmed · '+u+' unclear · '+m+' missing':'Start a brief to see its status.'
  if (count) count.textContent = `${result?.requirements.length ?? 0} items`
  $('deliverables').replaceChildren(...(result?.checklist??[]).map(t=>{const li=document.createElement('li');li.textContent=t;return li}))
  $('length-warning').textContent=result?.exceeds_word_limit?'The generated brief exceeds your selected word limit. Review or edit it.':''
  words()
  updateCharCount()
  applyReqFilter()
  updateReadinessBar()
  renderQuestions()
}

function scheduleAutoSave() {
  if (autoSaveSuppressed || !result || !briefText(editor).trim()) return
  dirty = true
  cancelAutoSave()
  autoSaveTimer = window.setTimeout(() => {
    autoSaveTimer = null
    if (busy || historyLoading || historyDeleting || historyPinningId) { scheduleAutoSave(); return }
    void saveBrief({ silent: true })
  }, 1500)
}

async function run(path: 'analyze' | 'refine') {
  if (busy || !await flushBeforeSwitch()) return
  const source = path === 'refine' ? result!.original_request : request.value.trim() || (context && 'See the attached file.')
  if (!source) return fail(new Error('Enter a request or attach a file before generating a brief.'))
  if(path==='refine' && (!answered().length || !confirm('Send these answers to the AI and regenerate your brief?'))) return
  const nextApproved={...approved,...Object.fromEntries(answered())}
  if(path==='refine' && Object.keys(nextApproved).length>20) return fail(new Error('Maximum 20 clarification answers per brief.'))
  if (path === 'analyze' && edited && !confirm('This will replace your edits. Continue?')) return
  cancelAutoSave()
  busy = generate.disabled = true
  $('request-error-banner').hidden = true
  $('generate-spinner').hidden = false
  $('generate-label').textContent = 'Generating...'
  labelButton()
  let shouldAutoSave = false
  try {
    const chosen = Number({ short: 100, standard: 250, detailed: 500 }[$<HTMLSelectElement>('select-length').value] ?? 250)
    const data = await getBrief(path, {
      request: source,
      attachment_context: path==='refine'?reviewedContext:context,
      preferences: { tone: $<HTMLSelectElement>('select-tone').value as Tone, word_limit: chosen, friendly: false },
      ...(path === 'refine' && { answers: Object.entries(nextApproved).map(([question, answer]) => ({ question, answer })), consent_to_update: true }),
    })
    const compare = result && (path==='refine'||result.original_request===source)
    if (!compare || await reviewChanges(result!,data,edited)) {
      rememberUndo()
      if (path==='analyze' && result?.original_request!==source) {activeBriefId=null;activePinned=false;activePinnedAt=null}
      autoSaveSuppressed=false
      result = data
      if(path==='refine') { approved=nextApproved; answers={} } else { approved={}; reviewedContext=context }
      edited = false
      version++
      if (path === 'analyze') { answers = {}; popup = true }
      renderResult()
      renderPopup()
      shouldAutoSave = true
    }
  } catch (e) {
    fail(e)
    // Keep the helpful error coaching message visible.
  } finally {
    busy = generate.disabled = false
    $('generate-spinner').hidden = true
    $('generate-label').textContent = 'Generate brief'
    labelButton()
  }
  if (shouldAutoSave) {dirty=true;void saveBrief({ silent: true })}
}

const applyTheme = (dark: boolean) => {
  document.documentElement.classList.toggle('dark', dark)
  themeToggle.setAttribute('aria-checked', String(dark))
  for (const c of ['bg-light-surface-container-high', 'border-light-outline']) themeToggle.classList.toggle(c, !dark)
  for (const c of ['bg-light-primary', 'border-light-primary']) themeToggle.classList.toggle(c, dark)
  const thumb = $('dark-mode-thumb').classList
  thumb.toggle('bg-light-on-surface-variant', !dark)
  thumb.toggle('bg-light-on-primary', dark)
  try { localStorage.setItem('briefready.theme', dark ? 'dark' : 'light') } catch { /* ignore storage errors */ }
}

try { applyTheme(localStorage.getItem('briefready.theme') === 'dark') } catch { applyTheme(false) }
themeToggle.onclick = () => applyTheme(!document.documentElement.classList.contains('dark'))

generate.onclick = () => run('analyze')
$('btn-answer-questions').onclick = () => {
  if (answered().length) return run('refine')
  popup = true
  renderPopup()
}
let lastEditAt=0
editor.addEventListener('beforeinput',()=>{const now=Date.now();if(!lastEditAt||now-lastEditAt>1000)rememberUndo();lastEditAt=now})
editor.oninput = () => { edited = true; words(); scheduleAutoSave() }
editor.addEventListener('paste',event=>{
  event.preventDefault()
  const text=event.clipboardData?.getData('text/plain')??''
  document.execCommand('insertText',false,text)
})
editor.addEventListener('drop',event=>event.preventDefault())

$('btn-clear').onclick = async () => {
  if (busy || !await flushBeforeSwitch()) return
  cancelAutoSave()
  rememberUndo()
  request.value = context = file.value = reviewedContext = ''
  approved={}
  activeBriefId = null
  activePinned = false
  activePinnedAt = null
  dirty=false;autoSaveSuppressed=false
  result = null
  answers = {}
  edited = popup = false
  version++
  $('attachment-pill').hidden = $('request-error-banner').hidden = true
  renderResult()
  renderPopup()
  renderHistoryViews()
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
  speechSynthesis.speak(new SpeechSynthesisUtterance(briefText(editor)))
}
let toastTimer:number|undefined
function toolNotice(message:string){const toast=$('copy-toast');toast.textContent=message;toast.hidden=false;clearTimeout(toastTimer);toastTimer=window.setTimeout(()=>toast.hidden=true,3200)}
$('btn-copy').onclick=async()=>{const text=briefText(editor).trim();if(!text)return toolNotice('Generate a brief first.');await copyText(text)?toolNotice(isMessageOutput(result)?'Message copied.':'Brief copied.'):toolNotice('Copy unavailable. Select and copy manually.')}
$('btn-copy-questions').onclick=async()=>{const questions=result?.questions??[];if(!questions.length)return toolNotice('No open questions.');const text=questions.map((q,i)=>(i+1)+'. ['+q.priority.toUpperCase()+'] '+q.question).join('\n');await copyText(text)?toolNotice('Questions copied.'):toolNotice('Copy unavailable. Select and copy manually.')}

request.value = ''

$('account-label').textContent=guest?'Public workspace · History stored in this browser':'Signed in as '+user?.email
$('brand-home').onclick=async(event)=>{
 event.preventDefault()
 if(busy||!await flushBeforeSwitch())return
 if((request.value.trim()||briefText(editor).trim())&&!confirm('Return to the cover page? Save or export any unsaved work first. Your sign-in will stay active.'))return
 location.assign('/landing.html')
}
$('btn-signout').onclick=async()=>{if(busy||!await flushBeforeSwitch())return;if(!guest)await signOut();location.replace('/auth.html')}
if(guest){$('btn-signout').textContent='Optional sign in';$('btn-signout').dataset.guest='true'}
$('btn-humanize').onclick=async()=>{
  if(busy||!briefText(editor).trim()||!await flushBeforeSwitch())return
  $('btn-humanize').textContent='Humanizing…';$<HTMLButtonElement>('btn-humanize').disabled=true
  busy=generate.disabled=true;labelButton()
  const before=briefText(editor)
  let updated = false
  try{const data=await rewrite(before,'humanize')
    if(!protectedFacts(before,data.text)){toolNotice('Rewrite changed a protected number, date, or scope word. Original retained.');return}
    if(briefText(editor)===before&&confirm('Review the proposed wording. Keep all requirements and uncertainty?\n\n'+data.text)){rememberUndo();showBrief(editor,data.text);edited=true;words();updated=true}
  }catch(e){toolNotice(e instanceof Error?e.message:'Humanize failed. Original retained.')}finally{busy=generate.disabled=false;labelButton();$('btn-humanize').textContent='Humanize';$<HTMLButtonElement>('btn-humanize').disabled=false}
  if (updated && !autoSaveSuppressed) {dirty=true;void saveBrief({ silent: true })}
}
$('btn-undo').onclick=async()=>{
  if(busy||!previous||!await flushBeforeSwitch()){if(!previous)toolNotice('Nothing to undo.');return}
  cancelAutoSave()
  const old=undoStack.pop()??previous;previous=undoStack.at(-1)??null
  result=old.result;approved=old.approved;context=reviewedContext=old.context
  activeBriefId=old.activeBriefId;activePinned=old.activePinned;activePinnedAt=old.activePinnedAt
  answers=old.pendingAnswers;popup=false;version++
  renderResult();showBrief(editor,old.text);request.value=old.requestText;edited=true;words();renderPopup();renderHistoryViews()
  dirty=false;autoSaveSuppressed=!activeBriefId
  if(activeBriefId)scheduleAutoSave()
  toolNotice('Previous version restored.')
}
$('btn-export').onclick=()=>{
  if(!briefText(editor).trim())return toolNotice('Generate a brief first.')
  const text=formatExport(briefText(editor),result,approved)
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='BriefReady-'+new Date().toISOString().slice(0,10)+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toolNotice('Text export downloaded.')
}
const dialog=$<HTMLDialogElement>('history-dialog')
const sidebarStatus=$('sidebar-status')
let historyLoading=false
let historyDeleting=false
let historyPinningId: string | null = null
const historyQuery='?select=id,original_request,brief,review,created_at&order=created_at.desc&limit=50'
function historyNotice(text:string){sidebarStatus.textContent=text}

function buildSectionLabel(text: string, withIcon: boolean) {
  const label = document.createElement('div')
  label.className = 'sidebar-section-label'
  if (withIcon) {
    const icon = document.createElement('span')
    icon.className = 'material-symbols-outlined'
    icon.setAttribute('aria-hidden', 'true')
    icon.textContent = 'push_pin'
    label.append(icon)
  }
  const span = document.createElement('span')
  span.textContent = text
  label.append(span)
  return label
}

let sidebarSearchTerm = ''
let reqFilter: 'all' | 'confirmed' | 'unclear' | 'missing' = 'all'
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const SAMPLE_PROMPTS: Record<string, string> = {
  portal: "We need an internal vendor onboarding portal so procurement stops emailing spreadsheets. Use Microsoft Entra ID SSO for internal staff. Route W-9 and security docs through Procurement -> Security -> Finance. Also notify #vendor-ops in Slack (not sure if every step or initial submit only). Live before Q3 audit.",
  mobile: "Redesign our daily habit tracker app for Q1 beta. Keep check-ins one-tap and support dark mode. Not sure yet whether we want Figma mockups or React Native code.",
  hackathon: "Prepare a 3-minute hackathon demo for BriefReady showing inconsistency detection, grounded quotes, auto-save history, pinning, and dark mode."
}

function updateCharCount() {
  const el = document.getElementById('char-count')
  if (el) el.textContent = `${request.value.length.toLocaleString()} / ${request.maxLength.toLocaleString()}`
  const chips = document.getElementById('starter-chips')
  if (chips) chips.hidden = request.value.trim().length > 0
}
request.addEventListener('input', updateCharCount)
request.addEventListener('keydown', (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter' && !busy) {
    ev.preventDefault()
    void run('analyze')
  }
})
document.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.sample ?? ''
    if (SAMPLE_PROMPTS[key]) {
      request.value = SAMPLE_PROMPTS[key]
      updateCharCount()
      request.focus()
    }
  })
})

function applyReqFilter() {
  list.querySelectorAll<HTMLLIElement>('li').forEach((li) => {
    const status = li.dataset.status ?? ''
    li.hidden = reqFilter !== 'all' && status !== reqFilter
  })
}
document.querySelectorAll<HTMLButtonElement>('[data-req-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    reqFilter = (btn.dataset.reqFilter as typeof reqFilter) || 'all'
    document.querySelectorAll<HTMLButtonElement>('[data-req-filter]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b === btn))
    })
    applyReqFilter()
  })
})

function closeMobileSidebar() {
  document.getElementById('brief-sidebar')?.classList.remove('is-open')
  const bd = document.getElementById('sidebar-backdrop')
  if (bd) bd.hidden = true
  document.getElementById('mobile-sidebar-toggle')?.setAttribute('aria-expanded', 'false')
}
document.getElementById('mobile-sidebar-toggle')?.addEventListener('click', () => {
  const open = document.getElementById('brief-sidebar')?.classList.toggle('is-open') ?? false
  const bd = document.getElementById('sidebar-backdrop')
  if (bd) bd.hidden = !open
  document.getElementById('mobile-sidebar-toggle')?.setAttribute('aria-expanded', String(open))
})
document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar)
document.getElementById('sidebar-search')?.addEventListener('input', (ev) => {
  sidebarSearchTerm = (ev.target as HTMLInputElement).value.trim().toLowerCase()
  renderHistoryViews()
})
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') closeMobileSidebar()
})

function updateReadinessBar() {
  const fill = document.getElementById('readiness-fill')
  const track = document.getElementById('readiness-track')
  const stats = document.getElementById('readiness-stats')
  const reqCount = document.getElementById('req-count')
  const empty = document.getElementById('brief-empty-state')
  const reqs = result?.requirements ?? []
  if (reqCount) reqCount.textContent = `${reqs.length} ${reqs.length === 1 ? 'item' : 'items'}`
  if (empty) {
    const showEmpty = !result && !briefText(editor).trim()
    empty.hidden = !showEmpty
    editor.hidden = showEmpty
  }
  if (!fill || !track || !stats) return
  if (!reqs.length) {
    fill.style.width = '0%'
    track.setAttribute('aria-valuenow', '0')
    stats.replaceChildren()
    return
  }
  const c = reqs.filter(r => r.status === 'confirmed').length
  const u = reqs.filter(r => r.status === 'unclear').length
  const m = reqs.filter(r => r.status === 'missing').length
  const pct = Math.round((c / reqs.length) * 100)
  track.setAttribute('aria-valuenow', String(pct))
  if (!prefersReducedMotion()) {
    gsap.to(fill, { width: pct + '%', duration: 0.4, ease: 'power2.out' })
  } else {
    fill.style.width = pct + '%'
  }
  const makePill = (cls: string, label: string) => {
    const s = document.createElement('span')
    s.className = 'r-pill ' + cls
    s.textContent = label
    return s
  }
  stats.replaceChildren(
    makePill('ok', `${c} confirmed`),
    makePill('warn', `${u} unclear`),
    makePill('err', `${m} missing`),
  )
}

function populateHistoryContainer(container: HTMLElement, rows: HistoryRow[], sidebar: boolean) {
  const filtered = sidebar && sidebarSearchTerm
    ? rows.filter(r => r.original_request.toLowerCase().includes(sidebarSearchTerm) || r.brief.toLowerCase().includes(sidebarSearchTerm))
    : rows
  const sorted = sortHistory(filtered)
  if (!sorted.length) {
    container.textContent = 'No saved briefs yet.'
    return
  }
  const pinned = sorted.filter(isPinned)
  const recent = sorted.filter(item => !isPinned(item))
  const nodes: HTMLElement[] = []
  if (pinned.length) {
    nodes.push(buildSectionLabel('Pinned', true))
    nodes.push(...pinned.map(item => savedEntry(item, sidebar)))
    if (recent.length) {
      nodes.push(buildSectionLabel('Recent', false))
      nodes.push(...recent.map(item => savedEntry(item, sidebar)))
    }
  } else {
    nodes.push(...sorted.map(item => savedEntry(item, sidebar)))
  }
  container.replaceChildren(...nodes)
}

function renderHistoryViews() {
  closeBriefMenu()
  $('sidebar-count').textContent = String(historyRows.length)
  populateHistoryContainer($('sidebar-items'), historyRows, true)
  if (dialog.open) {
    populateHistoryContainer($('history-items'), historyRows, false)
  }
}

async function openSaved(item:HistoryRow){
  closeMobileSidebar()
  if(busy){historyNotice('A brief is being processed. Try again when it finishes.');return}
  if((request.value.trim()||briefText(editor).trim())&&!confirm('Open this saved brief and replace the current workspace?'))return
  if(!await flushBeforeSwitch())return
  item=historyRows.find(row=>row.id===item.id)??item
  cancelAutoSave()
  dirty=false;autoSaveSuppressed=false
  const review = (item.review ?? {}) as SavedReview
  rememberUndo()
  result = review.result ?? null
  approved = review.approved ?? {}
  context = reviewedContext = review.context ?? ''
  activeBriefId = item.id
  activePinned = isPinned(item)
  activePinnedAt = getPinnedAt(item)
  answers = {}; popup = false; version++
  request.value = item.original_request
  renderResult()
  showBrief(editor,item.brief)
  edited = true
  words()
  renderPopup()
  renderHistoryViews()
  $('attachment-pill').hidden = true
  $('request-error-banner').hidden = true
  if(dialog.open)dialog.close()
  historyNotice('Saved brief opened.')
  request.focus({preventScroll:true})
}

async function togglePin(item: HistoryRow, button: HTMLButtonElement) {
  if (busy || savingBrief || historyDeleting || historyLoading || historyPinningId) {
    historyNotice('History is busy. Please try again.')
    return
  }
  if(!await flushBeforeSwitch())return
  item=historyRows.find(row=>row.id===item.id)??item
  const nextPinned = !isPinned(item)
  const nextPinnedAt = nextPinned ? new Date().toISOString() : null
  const nextReview = { ...(item.review ?? {}), pinned: nextPinned, pinned_at: nextPinnedAt }
  historyPinningId = item.id
  button.disabled = true
  historyNotice(nextPinned ? 'Pinning brief…' : 'Unpinning brief…')
  try {
    const updated = await historyRequest('PATCH', '?id=eq.' + encodeURIComponent(item.id), { review: nextReview })
    const rowData = updated.find(r => r.id === item.id)
    if (!rowData) throw new Error('Could not update pin status. Refresh history and try again.')
    historyRows = historyRows.map(r => (r.id === item.id ? rowData : r))
    if (activeBriefId === item.id) {
      activePinned = isPinned(rowData)
      activePinnedAt = getPinnedAt(rowData)
    }
    renderHistoryViews()
    historyNotice(nextPinned ? 'Brief pinned.' : 'Brief unpinned.')
    if (dialog.open) $('history-status').textContent = sidebarStatus.textContent
  } catch (e) {
    historyNotice(e instanceof Error ? e.message : 'Could not update pin status.')
    if (dialog.open) $('history-status').textContent = sidebarStatus.textContent
  } finally {
    historyPinningId = null
    button.disabled = false
  }
}

async function deleteSaved(item:HistoryRow,button:HTMLButtonElement){
  if(busy||savingBrief||historyDeleting||historyLoading||historyPinningId){historyNotice('History is busy. Please try again.');return}
  if(!confirm('Permanently delete this saved brief? Your current editor will not be cleared.'))return
  if(!await flushBeforeSwitch())return
  historyDeleting=true;button.disabled=true
  historyNotice('Deleting saved brief…')
  try{
    const deleted=await historyRequest('DELETE','?id=eq.'+encodeURIComponent(item.id))
    if(!deleted.some(row=>row.id===item.id))throw new Error('The saved brief could not be confirmed as deleted. Refresh history and try again.')
    historyRows = historyRows.filter(row => row.id !== item.id)
    if (activeBriefId === item.id) {
      cancelAutoSave()
      activeBriefId = null
      activePinned = false
      activePinnedAt = null
      dirty=false;autoSaveSuppressed=true
    }
    for(const snapshot of undoStack){if(snapshot.activeBriefId===item.id){snapshot.activeBriefId=null;snapshot.activePinned=false;snapshot.activePinnedAt=null}}
    renderHistoryViews()
    historyNotice('Saved brief deleted.')
    if(dialog.open)$('history-status').textContent=sidebarStatus.textContent
  }catch(e){
    historyNotice(e instanceof Error?e.message:'Could not delete saved brief.')
    if(dialog.open)$('history-status').textContent=sidebarStatus.textContent
  }finally{historyDeleting=false;button.disabled=false}
}

let openMenuEl: HTMLElement | null = null
let openMenuTrigger: HTMLButtonElement | null = null
let openMenuId: string | null = null

function closeBriefMenu() {
  if (openMenuEl) {
    openMenuEl.remove()
    openMenuEl = null
  }
  if (openMenuTrigger) {
    openMenuTrigger.setAttribute('aria-expanded', 'false')
    openMenuTrigger = null
  }
  openMenuId = null
}

function positionBriefMenu(menu: HTMLElement, trigger: HTMLButtonElement) {
  const rect = trigger.getBoundingClientRect()
  const menuW = menu.offsetWidth || 150
  const menuH = menu.offsetHeight || 84
  let left = rect.right - menuW
  if (left < 8) left = 8
  if (left + menuW > window.innerWidth - 8) left = window.innerWidth - menuW - 8
  let top = rect.bottom + 4
  if (top + menuH > window.innerHeight - 8 && rect.top - menuH - 4 >= 8) {
    top = rect.top - menuH - 4
  }
  menu.style.left = `${Math.round(left)}px`
  menu.style.top = `${Math.round(top)}px`
}

function toggleBriefMenu(item: HistoryRow, trigger: HTMLButtonElement) {
  const pinned = isPinned(item)
  if (openMenuId === item.id && openMenuTrigger === trigger) {
    closeBriefMenu()
    return
  }
  closeBriefMenu()

  const menu = document.createElement('div')
  menu.className = 'saved-brief-menu'
  menu.setAttribute('role', 'menu')
  menu.setAttribute('aria-label', 'Brief actions')

  const pinItem = document.createElement('button')
  pinItem.type = 'button'
  pinItem.className = 'menu-item-pin'
  pinItem.setAttribute('role', 'menuitem')
  const pinIcon = document.createElement('span')
  pinIcon.className = 'material-symbols-outlined'
  pinIcon.setAttribute('aria-hidden', 'true')
  pinIcon.textContent = 'push_pin'
  const pinLabel = document.createElement('span')
  pinLabel.textContent = pinned ? 'Unpin' : 'Pin'
  pinItem.append(pinIcon, pinLabel)
  pinItem.onclick = (ev) => {
    ev.stopPropagation()
    closeBriefMenu()
    void togglePin(item, trigger)
  }

  const delItem = document.createElement('button')
  delItem.type = 'button'
  delItem.className = 'menu-item-delete'
  delItem.setAttribute('role', 'menuitem')
  const delIcon = document.createElement('span')
  delIcon.className = 'material-symbols-outlined'
  delIcon.setAttribute('aria-hidden', 'true')
  delIcon.textContent = 'delete'
  const delLabel = document.createElement('span')
  delLabel.textContent = 'Delete'
  delItem.append(delIcon, delLabel)
  delItem.onclick = (ev) => {
    ev.stopPropagation()
    closeBriefMenu()
    void deleteSaved(item, trigger)
  }

  menu.append(pinItem, delItem)
  const host = dialog.open ? dialog : document.body
  host.append(menu)
  positionBriefMenu(menu, trigger)
  trigger.setAttribute('aria-expanded', 'true')
  openMenuEl = menu
  openMenuTrigger = trigger
  openMenuId = item.id
  pinItem.focus({ preventScroll: true })
}

document.addEventListener('click', (ev) => {
  if (!openMenuEl) return
  const target = ev.target as Node | null
  if (target && (openMenuEl.contains(target) || openMenuTrigger?.contains(target))) return
  closeBriefMenu()
})
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && openMenuEl) {
    const trigger = openMenuTrigger
    closeBriefMenu()
    trigger?.focus({ preventScroll: true })
  }
})
window.addEventListener('resize', closeBriefMenu)
document.addEventListener('scroll', closeBriefMenu, true)

function savedEntry(item:HistoryRow,sidebar:boolean){
  const pinned = isPinned(item)
  const active = item.id === activeBriefId
  const entry=document.createElement('div')
  entry.className = [
    sidebar ? 'sidebar-entry' : 'history-dialog-entry',
    pinned ? 'is-pinned' : '',
    active ? 'is-active' : '',
  ].filter(Boolean).join(' ')
  if (active) entry.setAttribute('aria-current', 'true')

  const fullTitle = item.original_request.trim().replace(/\s+/g, ' ')
  const dateText = new Date(item.created_at).toLocaleDateString()
  const title=document.createElement('button')
  title.type='button'
  title.className='saved-brief-title'
  title.textContent = fullTitle.slice(0, sidebar ? 60 : 100)
  title.title = `${fullTitle.slice(0, 140)} · ${dateText}`
  title.onclick = () => {
    closeBriefMenu()
    openSaved(item)
  }

  if (sidebar) {
    entry.append(title)
  } else {
    const meta = document.createElement('div')
    meta.className = 'saved-brief-meta'
    const date = document.createElement('small')
    date.textContent = dateText
    meta.append(title, date)
    entry.append(meta)
  }

  if (pinned) {
    const pinIcon = document.createElement('span')
    pinIcon.className = 'material-symbols-outlined saved-brief-pin-icon'
    pinIcon.setAttribute('aria-hidden', 'true')
    pinIcon.title = 'Pinned'
    pinIcon.textContent = 'push_pin'
    entry.append(pinIcon)
  }

  const more = document.createElement('button')
  more.type = 'button'
  more.className = 'saved-brief-more'
  more.setAttribute('aria-haspopup', 'menu')
  more.setAttribute('aria-expanded', 'false')
  more.setAttribute('aria-label', 'More options')
  more.title = 'More options'
  const moreIcon = document.createElement('span')
  moreIcon.className = 'material-symbols-outlined'
  moreIcon.setAttribute('aria-hidden', 'true')
  moreIcon.textContent = 'more_vert'
  more.append(moreIcon)
  more.onclick = (ev) => {
    ev.stopPropagation()
    toggleBriefMenu(item, more)
  }
  entry.append(more)
  return entry
}

async function flushBeforeSwitch():Promise<boolean>{
 if(savingBrief||historyDeleting||historyLoading||historyPinningId){historyNotice('Please finish the current history operation before switching.');return false}
 if(!dirty)return true
 cancelAutoSave()
 await saveBrief({silent:true})
 return !dirty&&!savingBrief
}
window.addEventListener('beforeunload',event=>{if(dirty||savingBrief){event.preventDefault();event.returnValue=''}})
async function saveBrief(options: { silent?: boolean } = {}) {
  const { silent = false } = options
  if (!result || !briefText(editor).trim()) return
  if(historyDeleting||historyLoading||historyPinningId||busy){scheduleAutoSave();return}
  if (savingBrief) {
    saveQueued = true
    return
  }
  savingBrief = true
  dirty = false
  saveQueued = false
  historyNotice(activeBriefId ? 'Updating saved brief…' : 'Saving brief to history…')
  const priorRow = historyRows.find(row=>row.id===activeBriefId)
  const text = briefText(editor)
  const revisions = revisionFields(priorRow, {originalRequest:result.original_request,text,result,approved,context:reviewedContext})
  const payload = {
    original_request: result.original_request,
    brief: text,
    review: {
      ...(priorRow?.review??{}),
      ...revisions,
      result,
      approved,
      context: reviewedContext,
      pinned: activePinned,
      pinned_at: activePinnedAt,
    } satisfies SavedReview,
  }
  try {
    const rows = activeBriefId
      ? await historyRequest('PATCH', '?id=eq.' + encodeURIComponent(activeBriefId), payload)
      : await historyRequest('POST', '', payload)
    if (!rows.length) throw new Error('Save could not be confirmed.')
    const saved = rows[0]
    activeBriefId = saved.id
    activePinned = isPinned(saved)
    activePinnedAt = getPinnedAt(saved)
    const exists = historyRows.some(r => r.id === saved.id)
    historyRows = exists
      ? historyRows.map(r => (r.id === saved.id ? saved : r))
      : [saved, ...historyRows]
    renderHistoryViews()
    historyNotice(silent ? 'Saved automatically.' : 'Brief saved.')
  } catch (e) {
    dirty=true
    const message = e instanceof Error ? e.message : 'Could not save brief.'
    historyNotice(silent ? 'Auto-save failed — use Save now to retry.' : message)
    if (!silent) fail(e)
  } finally {
    savingBrief = false
    if (saveQueued && result && briefText(editor).trim()) {
      saveQueued = false
      void saveBrief({ silent: true })
    }
  }
}

async function refreshSidebar(){
  const refresh=$<HTMLButtonElement>('sidebar-refresh')
  if(historyLoading||savingBrief||historyDeleting||historyPinningId)return
  historyLoading=true;refresh.disabled=true;refresh.textContent='Refreshing…';$('sidebar-items').setAttribute('aria-busy','true')
  historyNotice('Loading saved briefs…')
  try{
    historyRows = await historyRequest('GET',historyQuery)
    renderHistoryViews()
    historyNotice('History up to date.')
  }catch(e){historyNotice(e instanceof Error?e.message:'History unavailable. Refresh to retry.')}
  finally{historyLoading=false;refresh.disabled=false;refresh.textContent='Refresh history';$('sidebar-items').removeAttribute('aria-busy')}
}
$('sidebar-refresh').onclick=()=>void refreshSidebar()
$('btn-new-brief').onclick=()=>{
  if(busy||savingBrief){historyNotice('A brief is being processed. Try again when it finishes.');return}
  if((request.value.trim()||briefText(editor).trim())&&!confirm('Start a new brief? Export or save your current work first if needed.'))return
  $('btn-clear').click()
  request.focus()
}
$('btn-close-history').onclick=()=>dialog.close()
async function showHistory(){
  if(savingBrief||historyDeleting||historyPinningId||historyLoading){historyNotice('History is busy. Try again.');return}
  historyLoading=true
  const items=$('history-items');items.textContent='Loading…';$('history-status').textContent=''
  if(!dialog.open)dialog.showModal()
  try{
    historyRows = await historyRequest('GET',historyQuery)
    renderHistoryViews()
  }catch(e){items.textContent=e instanceof Error?e.message:'Could not load history.'}
  finally{historyLoading=false}
}
$('btn-history').onclick=()=>{if(!busy)void showHistory();else historyNotice('A brief is being processed. Try again when it finishes.')}
async function restoreSavedVersion(snapshot: Snapshot) {
  if (busy || !activeBriefId || !snapshot.result || !await flushBeforeSwitch()) return
  if (!confirm('Restore this version as a new revision? Your current saved brief will remain in version history.')) return
  cancelAutoSave();rememberUndo()
  result=snapshot.result;approved={...snapshot.approved};context=reviewedContext=snapshot.context
  request.value=snapshot.originalRequest;answers={};popup=false;version++;edited=true;autoSaveSuppressed=false
  $('attachment-pill').hidden=true;renderResult();showBrief(editor,snapshot.text);words();renderPopup()
  dirty=true;await saveBrief()
  if(!dirty)toolNotice('Version restored as a new revision.')
}
$('btn-versions').onclick=async()=>{
  if(busy||!result||!await flushBeforeSwitch())return
  const row=historyRows.find(r=>r.id===activeBriefId)
  if(!row){toolNotice('Save this brief before opening version history.');return}
  showVersions(row,v=>void restoreSavedVersion(v))
}
$('btn-save').onclick=async()=>{if(!busy&&result&&briefText(editor).trim()){cancelAutoSave();autoSaveSuppressed=false;dirty=true;await saveBrief()}}
document.body.style.visibility='visible'
void refreshSidebar()

renderResult()
initWalkthrough('workspace')
updateCharCount()
updateReadinessBar()
