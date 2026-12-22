import type { Tone } from './BriefToolbar'

export type Question = {
  question: string
  priority: 'high' | 'medium' | 'low'
  field_type: 'text' | 'date' | 'number' | 'choice'
  choices?: string[]
}

export type BriefResponse = {
  original_request: string
  brief: string
  requirements: { description: string; status: 'confirmed' | 'unclear' | 'missing'; quote: string }[]
  questions: Question[]
}

export type Body = {
  request: string
  attachment_context?: string
  preferences: { tone: Tone; word_limit: number; friendly: boolean }
  answers?: { question: string; answer: string }[]
  consent_to_update?: boolean
}

const BASE = import.meta.env.VITE_API_BASE_URL
export const isMock = !BASE

export async function getBrief(path: 'analyze' | 'refine', body: Body): Promise<BriefResponse> {
  if (!BASE) {
    const added = body.answers?.map((a) => `\n- ${a.question} ${a.answer}`).join('') ?? ''
    return {
      original_request: body.request,
      brief: `SAMPLE DATA (not AI output)\n\n- A website that works on phones${added}`,
      requirements: [{ description: 'Works on phones', status: 'confirmed', quote: 'work on phones' }],
      questions: [
        { question: 'When do you need it?', priority: 'high', field_type: 'date' },
        { question: 'Do you want to sell online?', priority: 'high', field_type: 'choice', choices: ['Yes', 'No'] },
      ],
    }
  }

  const res = await fetch(`${BASE}/api/v1/briefs/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  }).catch(() => {
    throw new Error('Could not reach the server. Check your connection and try again.')
  })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error(typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status}). Try again.`)
  }
  return res.json()
}
async function send(path: string, init: RequestInit) {
  if (!BASE) throw new Error('This needs the server. You are in sample mode.')
  const res = await fetch(`${BASE}/api/v1/${path}`, {
    method: 'POST', signal: AbortSignal.timeout(90000), ...init,
  }).catch(() => { throw new Error('Could not reach the server. Try again.') })
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new Error(typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status}).`)
  }
  return res.json()
}

export function extractFile(file: File): Promise<{ context: string; truncated: boolean }> {
  const form = new FormData()
  form.append('file', file)
  return send('attachments/extract', { body: form })
}

export function fixGrammar(text: string): Promise<{ text: string }> {
  return send('rewrite', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, action: 'grammar', word_limit: 1000 }),
  })
}
export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData()
  const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm'
  form.append('file', audio, `voice.${ext}`)
  form.append('consent', 'true')
  const data = await send('speech/transcribe', { body: form })
  if (typeof data.text !== 'string') throw new Error('Unexpected reply from the server.')
  return data.text
}