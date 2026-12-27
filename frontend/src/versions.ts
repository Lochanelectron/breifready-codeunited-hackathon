import type { BriefResponse } from './api'
import type { HistoryRow } from './auth'

export const MAX_PREVIOUS_VERSIONS = 20
export type Snapshot = {
  savedAt: string
  originalRequest: string
  text: string
  result: BriefResponse | null
  approved: Record<string,string>
  context: string
}
export type RevisionFields = {
  revisions?: Snapshot[]
  revision_at?: string
}

export function snapshot(row: HistoryRow): Snapshot {
  const review = row.review ?? {}
  return {
    savedAt: typeof review.revision_at === 'string' ? review.revision_at : row.created_at,
    originalRequest: row.original_request,
    text: row.brief,
    result: (review.result as BriefResponse | undefined) ?? null,
    approved: (review.approved as Record<string,string> | undefined) ?? {},
    context: typeof review.context === 'string' ? review.context : '',
  }
}
export function previousVersions(row: HistoryRow): Snapshot[] {
  const entries = row.review?.revisions
  return Array.isArray(entries) ? entries.filter((v): v is Snapshot =>
    !!v && typeof v.savedAt === 'string' && typeof v.text === 'string' &&
    typeof v.originalRequest === 'string' && typeof v.context === 'string' &&
    !!v.approved && typeof v.approved === 'object' &&
    (v.result === null || (typeof v.result === 'object' && Array.isArray(v.result.requirements)))) : []
}
// Object-key order may change when a JSONB value is returned by PostgreSQL.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value !== null && typeof value === 'object') {
    const obj = value as Record<string,unknown>
    return '{' + Object.keys(obj).sort().map(k => JSON.stringify(k)+':'+canonical(obj[k])).join(',') + '}'
  }
  return JSON.stringify(value) ?? 'null'
}
export function revisionFields(row: HistoryRow | undefined, next: Omit<Snapshot,'savedAt'>, now = new Date().toISOString()): Required<RevisionFields> {
  if (!row) return { revisions: [], revision_at: now }
  const current = snapshot(row)
  const { savedAt, ...contents } = current
  const previous = previousVersions(row)
  if (canonical(contents) === canonical(next)) return {revisions: previous, revision_at: savedAt}
  return {revisions: [current, ...previous].slice(0,MAX_PREVIOUS_VERSIONS), revision_at: now}
}

export function compareVersions(older: Snapshot, current: Snapshot) {
  const normalize = (s: string) => s.trim().replace(/\s+/g,' ').toLowerCase()
  const old = older.result?.requirements ?? [], next = current.result?.requirements ?? []
  const signature = (r: typeof old[number]) => canonical([normalize(r.description),r.status,r.quote,r.source ?? ''])
  const added = next.filter(r => !old.some(o => signature(o) === signature(r)))
  const removed = old.filter(r => !next.some(n => signature(n) === signature(r)))
  const questions = [...new Set([...Object.keys(older.approved), ...Object.keys(current.approved)])]
  const answerChanges = questions.filter(q => older.approved[q] !== current.approved[q]).map(q => ({
    question:q, before:older.approved[q], after:current.approved[q],
  }))
  return { added, removed, answerChanges, textChanged: older.text !== current.text,
    contextChanged: older.context !== current.context, requestChanged: older.originalRequest !== current.originalRequest }
}

export function showVersions(row: HistoryRow, onRestore: (version: Snapshot) => void) {
  const dialog = document.createElement('dialog')
  dialog.className = 'integrity-dialog version-dialog'
  dialog.setAttribute('aria-label','Brief version history')
  const title = document.createElement('h2'); title.textContent = 'Brief version history'
  const intro = document.createElement('p')
  intro.textContent = 'Compare saved revisions. Restoring creates a new revision; the current saved brief remains available. The latest 20 previous versions are retained.'
  const current = snapshot(row), previous = previousVersions(row)
  const select = document.createElement('select'); select.setAttribute('aria-label','Select previous version')
  previous.forEach((v,i) => {
    const option = document.createElement('option'); option.value = String(i)
    option.textContent = 'Previous version ' + (i+1) + ' · ' + new Date(v.savedAt).toLocaleString()
    select.append(option)
  })
  const details = document.createElement('div'); details.className = 'version-details'
  const restore = document.createElement('button'); restore.type='button'; restore.textContent='Restore as new revision'
  const close = document.createElement('button'); close.type='button'; close.textContent='Close'
  const actions=document.createElement('div');actions.className='integrity-actions';actions.append(close,restore)
  function render() {
    details.replaceChildren()
    const selected = previous[Number(select.value)]
    restore.disabled = !selected?.result
    if (!selected) { details.textContent='No previous versions yet. Changes to this brief will appear after saving.'; return }
    const changes=compareVersions(selected,current)
    function section(label:string,items:string[]) {
      if(!items.length)return
      const h=document.createElement('h3');h.textContent=label
      const list=document.createElement('ul')
      for(const item of items){const li=document.createElement('li');li.textContent=item;list.append(li)}
      details.append(h,list)
    }
    const describe=(r:NonNullable<Snapshot['result']>['requirements'][number])=>r.status.toUpperCase()+' · '+r.description+(r.quote?' — “'+r.quote+'”':'')
    section('Earlier requirements — changed or absent now',changes.removed.map(describe))
    section('Current requirements — new or changed',changes.added.map(describe))
    section('Approved clarification changes',changes.answerChanges.map(c=>c.question+' — '+(c.before??'Not answered')+' → '+(c.after??'Not answered')))
    section('Other changes',[...(changes.requestChanged?['Original request changed.']:[]),...(changes.contextChanged?['Attachment context changed.']:[]),...(changes.textChanged?['Brief text changed.']:[])])
    if(!changes.added.length&&!changes.removed.length&&!changes.answerChanges.length&&!changes.textChanged&&!changes.contextChanged&&!changes.requestChanged) section('Comparison',['No differences in the compared fields.'])
    const pair=document.createElement('div');pair.className='version-text-pair'
    for(const [label,value] of [['Earlier brief',selected.text],['Current brief',current.text]]){
      const panel=document.createElement('section'), h=document.createElement('h3'), pre=document.createElement('pre')
      h.textContent=label;pre.textContent=value;panel.append(h,pre);pair.append(panel)
    }
    details.append(pair)
    if(!selected.result)section('Restore unavailable',['This older saved brief has no structured review. Its text is still shown above.'])
  }
  select.onchange=render
  close.onclick=()=>dialog.close()
  restore.onclick=()=>{const selected=previous[Number(select.value)];if(selected?.result){dialog.close();onRestore(selected)}}
  dialog.append(title,intro)
  if(previous.length)dialog.append(select)
  dialog.append(details,actions);document.body.append(dialog)
  dialog.addEventListener('close',()=>dialog.remove(),{once:true})
  render();dialog.showModal()
}
