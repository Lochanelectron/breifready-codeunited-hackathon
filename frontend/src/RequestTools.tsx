import { useState } from 'react'
import { Paperclip, SpellCheck } from 'lucide-react'
import { extractFile, fixGrammar } from './api'

export type Attachment = { name: string; text: string; truncated: boolean }

type Props = {
  request: string
  onRequest: (text: string) => void
  attachment: Attachment | null
  onAttachment: (a: Attachment | null) => void
}

const btn = 'cursor-pointer rounded-md border border-slate-300 px-3 py-1 disabled:opacity-40'

export default function RequestTools({ request, onRequest, attachment, onAttachment }: Props) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [fix, setFix] = useState<{ from: string; to: string } | null>(null)

  const attempt = async (label: string, task: () => Promise<void>) => {
    setBusy(label)
    setError('')
    try { await task() }
    catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.') }
    finally { setBusy('') }
  }

  const upload = (file?: File) => {
    if (!file) return
    if (file.size > 3 * 1024 * 1024) return setError('Files must be 3 MB or smaller.')
    attempt('Reading file…', async () => {
      const data = await extractFile(file)
      onAttachment({ name: file.name, text: data.context, truncated: data.truncated })
    })
  }

  return (
    <div className="mt-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <label className={btn}>
            <Paperclip size={16} />Attach file
          <input type="file" className="sr-only" disabled={!!busy}
            accept=".txt,.pdf,.docx,.png,.jpg,.jpeg,.webp"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <button className={btn} disabled={!!busy || !request.trim()}
          onClick={() => attempt('Checking grammar…', async () => {
            const data = await fixGrammar(request)
            setFix({ from: request, to: data.text })
          })}>
                    <SpellCheck size={16} />Fix grammar
        </button>
        <span role="status">{busy}</span>
      </div>

      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}

      {fix && fix.from === request && (
        <div className="mt-2 rounded-md border border-amber-400 p-3">
          <p className="whitespace-pre-wrap">{fix.to}</p>
          <button className={`${btn} mt-2`} onClick={() => { onRequest(fix.to); setFix(null) }}>Use this</button>
          <button className={`${btn} ml-2 mt-2`} onClick={() => setFix(null)}>Keep mine</button>
        </div>
      )}

      {attachment && (
        <div className="mt-2">
          <div className="flex items-center justify-between gap-2">
            <span className="break-all">{attachment.name}: check the text read from it</span>
            <button className={btn} onClick={() => onAttachment(null)}>Remove</button>
          </div>
          {attachment.truncated && <p className="text-amber-700">Long file: only the first part was kept.</p>}
          <textarea aria-label="Text read from attachment" value={attachment.text} maxLength={8000}
            onChange={(e) => onAttachment({ ...attachment, text: e.target.value })}
            className="mt-1 h-24 w-full rounded-md border border-slate-300 p-2" />
        </div>
      )}
    </div>
  )
}