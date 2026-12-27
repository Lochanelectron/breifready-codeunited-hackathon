import { getAccessToken } from './auth'
import type { Tone } from './BriefToolbar'

export type Question = {
  question: string
  priority: 'high' | 'medium' | 'low'
  field_type: 'text' | 'date' | 'number' | 'choice'
  choices?: string[]
}

export type IntegrityIssue = { field:string; message:string; evidence:string[]; question:string; choices?:string[] }
export type BriefResponse = {
  output_kind?: 'project' | 'message'
  message_notice?: string | null
  original_request: string
  brief: string
  requirements: { description: string; status: 'confirmed' | 'unclear' | 'missing'; quote: string; source?: string }[]
  questions: Question[]
  checklist: string[]
  word_count: number
  exceeds_word_limit: boolean
  integrity_issues?: IntegrityIssue[]
  readiness?: {state:'needs_decisions'|'review_recommended'|'ready_for_review';essential_open:number;optional_open:number;reasons:string[]}
  mascot_message?: string | null
}

// Older saved records or an older response may omit the kind. A generated
// project review always has requirements; do not infer message for explicit projects.
export function isMessageOutput(result: BriefResponse | null | undefined): boolean {
  if(!result)return false
  if(result.output_kind)return result.output_kind==='message'
  return !!result.brief.trim()&&!result.requirements.length&&!result.questions.length&&!result.checklist.length&&!result.readiness&&!result.integrity_issues?.length
}

export type Body = {
  request: string
  attachment_context?: string
  preferences: { tone: Tone; word_limit: number; friendly: boolean }
  answers?: { question: string; answer: string }[]
  consent_to_update?: boolean
}

const BASE = (import.meta.env.VITE_API_BASE_URL||'').replace(/\/$/,'')
export const isMock = false
export async function getBrief(path: 'analyze' | 'refine', body: Body): Promise<BriefResponse> {
 const guest=new URLSearchParams(location.search).get('guest')==='1'
 return send((guest?'guest/':'briefs/')+path,{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},guest)
}
async function send(path: string, init: RequestInit, guest=new URLSearchParams(location.search).get('guest')==='1') {
  if(guest&&!path.startsWith('guest/'))path='guest/'+path
  if (!BASE) throw new Error('Backend URL is not configured.')
  const headers=new Headers(init.headers)
  if(!guest)headers.set('Authorization','Bearer '+await getAccessToken())
  const res = await fetch(`${BASE}/api/v1/${path}`, {
    method: 'POST', signal: AbortSignal.timeout(90000), ...init, headers,
  }).catch(() => { throw new Error('Could not reach the server. Try again.') })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    const detail=data?.detail
    if(typeof detail?.message==='string')throw new Error(detail.message)
    if(typeof detail==='string')throw new Error(detail)
    if(res.status===422)throw new Error('Please check the request and field lengths.')
    throw new Error(`Request failed (${res.status}).`)
  }
  return res.json()
}

export function extractFile(file: File): Promise<{ context: string; truncated: boolean }> {
  const form = new FormData()
  form.append('file', file)
  return send('attachments/extract', { body: form })
}

export function rewrite(text: string, action: 'grammar'|'humanize'): Promise<{ text: string }> {
  return send('rewrite', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, action, word_limit: 1000 }),
  })
}
export const fixGrammar=(text:string)=>rewrite(text,'grammar')
export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData()
  const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm'
  form.append('file', audio, `voice.${ext}`)
  form.append('consent', 'true')
  const data = await send('speech/transcribe', { body: form })
  if (typeof data.text !== 'string') throw new Error('Unexpected reply from the server.')
  return data.text
}