import { useState } from 'react'

export type Tone = 'professional' | 'technical' | 'conversational' | 'simple'

type Props = {
  brief: string
  tone: Tone
  wordLimit: number
  onTone: (tone: Tone) => void
  onWordLimit: (limit: number) => void
}

const control = 'rounded-md border border-slate-300 px-2 py-1'

export default function BriefToolbar({ brief, tone, wordLimit, onTone, onWordLimit }: Props) {
  const [status, setStatus] = useState('')
  const words = brief.trim() ? brief.trim().split(/\s+/).length : 0

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(brief)
      setStatus('Copied')
    } catch {
      setStatus('Copy failed')
    }
    setTimeout(() => setStatus(''), 2000)
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
      <label>
        Tone{' '}
        <select value={tone} onChange={(e) => onTone(e.target.value as Tone)} className={control}>
          <option value="professional">Professional</option>
          <option value="technical">Technical</option>
          <option value="conversational">Conversational</option>
          <option value="simple">Simple</option>
        </select>
      </label>
      <label>
        Length{' '}
        <select value={wordLimit} onChange={(e) => onWordLimit(Number(e.target.value))} className={control}>
          {[100, 250, 500, 1000].map((n) => (
            <option key={n} value={n}>{n} words</option>
          ))}
        </select>
      </label>
      <span className="text-slate-500">{words} / {wordLimit} words</span>
      <button onClick={copy} disabled={!brief} className={`${control} ml-auto disabled:opacity-40`}>
        Copy
      </button>
      <span role="status">{status}</span>
    </div>
  )
}