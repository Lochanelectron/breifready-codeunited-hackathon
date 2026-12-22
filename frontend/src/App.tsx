import { useState } from 'react'
import { X } from 'lucide-react'
import Clarifications from './Clarifications'
import BriefToolbar, { type Tone } from './BriefToolbar'
import RequestTools, { type Attachment } from './RequestTools'
import { VoiceInput, ReadAloud } from './Voice'
import Mascot from './Mascot'
import { getBrief, isMock, type BriefResponse } from './api'

const panel = 'flex min-h-[680px] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white'
const button = 'rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-40'
const box = 'w-full flex-1 resize-none p-4 leading-7 focus:outline-2 focus:-outline-offset-2 focus:outline-blue-600'
const bar = 'border-slate-200 px-4 py-3'
const badge = { confirmed: 'bg-[#dff6dd] text-[#0b530b]', unclear: 'bg-[#ffede5] text-[#743400]', missing: 'bg-[#ffdad6] text-[#93000a]' }

export default function App() {
  const [request, setRequest] = useState('')
  const [brief, setBrief] = useState('')
  const [result, setResult] = useState<BriefResponse | null>(null)
  const [pending, setPending] = useState<BriefResponse | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [edited, setEdited] = useState(false)
  const [tone, setTone] = useState<Tone>('professional')
  const [wordLimit, setWordLimit] = useState(250)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [attachment, setAttachment] = useState<Attachment | null>(null)
  const [friendly, setFriendly] = useState(false)
  const [open, setOpen] = useState(false)

  const apply = (data: BriefResponse) => {
    setResult(data); setBrief(data.brief); setEdited(false); setPending(null)
  }

  const run = async (path: 'analyze' | 'refine') => {
    if (path === 'analyze' && edited && !window.confirm('This will replace your edits. Continue?')) return
    setLoading(true)
    setError('')
    try {
      const preferences = { tone, word_limit: wordLimit, friendly: false }
      const attachment_context = attachment?.text ?? ''
      if (path === 'analyze') {
        apply(await getBrief(path, { request, preferences, attachment_context }))
        setAnswers({})
        setOpen(true)
      } else {
        const list = Object.entries(answers)
          .filter(([, a]) => a.trim())
          .map(([question, answer]) => ({ question, answer }))
        const data = await getBrief(path, {
          request: result!.original_request, preferences, attachment_context, answers: list, consent_to_update: true,
        })
        const lost = result!.requirements.some(
          (r) => r.status === 'confirmed' && !data.requirements.some(
            (n) => n.status === 'confirmed' && n.description === r.description))
        if (lost || edited) setPending(data)
        else apply(data)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  const clear = () => {
    setRequest(''); setBrief(''); setResult(null); setPending(null)
    setAnswers({}); setEdited(false); setError(''); setAttachment(null); setOpen(false)
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className={`border-b ${friendly ? 'border-amber-300 bg-amber-100' : 'border-slate-200 bg-white'}`}>
        <div className="mx-auto flex h-14 max-w-[1360px] items-center justify-between px-6">
          <div className="flex items-center gap-2">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="20" height="20" rx="4" fill="#004F8F" />
              <path d="M7 8H17M7 12H14M7 16H11" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
              <circle cx="16.5" cy="15.5" r="2" fill="#fff" />
            </svg>
            <h1>BriefReady</h1>
          </div>
          <label className="flex items-center gap-2 text-sm font-bold">
            Friendly mode
            <input type="checkbox" role="switch" className="switch" checked={friendly} onChange={(e) => setFriendly(e.target.checked)} />
          </label>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1360px] flex-1 gap-4 p-6 lg:grid-cols-2">
        <section className={panel}>
          <div className={`${bar} border-b`}><h2><label htmlFor="request">Your request</label></h2></div>
          <textarea id="request" value={request} onChange={(e) => setRequest(e.target.value)}
            maxLength={12000} placeholder="Describe what you need, in your own words." className={box} />
          <div className={`${bar} actions border-t bg-slate-50`}>
            <RequestTools request={request} onRequest={setRequest} attachment={attachment} onAttachment={setAttachment} />
            <VoiceInput onText={(t) => setRequest((r) => (r ? `${r} ${t}` : t).slice(0, 12000))} />
            <button disabled={loading} onClick={clear}><X size={16} />Clear</button>
            <button className="ml-auto bg-blue-600 text-white disabled:opacity-40" disabled={loading || !request.trim()} onClick={() => run('analyze')}>
              {loading ? 'Working…' : 'Generate brief'}
            </button>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          </div>
        </section>

        <section className={panel}>
          <div className={`${bar} brief-head flex flex-wrap items-center justify-between gap-2 border-b`}>
            <h2><label htmlFor="brief">Generated brief{isMock && ' (sample mode)'}</label></h2>
            <BriefToolbar brief={brief} tone={tone} wordLimit={wordLimit} onTone={setTone} onWordLimit={setWordLimit} />
            <ReadAloud text={brief} />
          </div>
          <textarea id="brief" value={brief} onChange={(e) => { setBrief(e.target.value); setEdited(true) }}
            placeholder="Your brief will appear here." className={`${box} min-h-56 text-sm`} />

          {pending && (
            <div className="m-3 rounded-lg border border-amber-400 p-3 text-sm">
              <p className="font-bold">Review the new version. Your current text is above.</p>
              <pre className="my-2 whitespace-pre-wrap font-sans">{pending.brief}</pre>
              <button className={`${button} bg-blue-600 text-white`} onClick={() => apply(pending)}>Use new</button>
              <button className={`${button} ml-2`} onClick={() => setPending(null)}>Keep current</button>
            </div>
          )}

          {result && (
            <>
              <div className={`${bar} border-t bg-slate-50/50`}>
                <h2 className="mb-2">Requirements</h2>
                <ul className="space-y-2 text-sm">
                  {result.requirements.map((r, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-white p-2">
                      <span>{r.description}{r.quote && <span className="block text-xs text-slate-500">“{r.quote}”</span>}</span>
                      <span className={`rounded px-2 py-0.5 text-xs font-bold capitalize ${badge[r.status]}`}>{r.status}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {result.questions.length > 0 && (
                <div className={`${bar} flex items-center justify-between gap-2 border-t bg-slate-50`}>
                  <span className="text-xs">{result.questions.length} questions to clarify</span>
                  <button className={`${button} border border-slate-200 bg-white text-blue-600`} disabled={loading} onClick={() => setOpen(true)}>
                    Answer questions
                  </button>
                </div>
              )}
              {open && result.questions.length > 0 && (
                <Clarifications questions={result.questions} friendly={friendly} answers={answers}
                  onChange={(q, a) => setAnswers((prev) => ({ ...prev, [q]: a }))}
                  onSubmit={() => { setOpen(false); run('refine') }}
                  onClose={() => setOpen(false)} />
              )}
            </>
          )}
        </section>
      </main>

      <footer className={`px-6 py-3 text-xs text-slate-500 ${friendly ? 'pb-48' : ''}`}>BriefReady</footer>
      {friendly && !error && <Mascot loading={loading} questionCount={result ? result.questions.length : null} />}
    </div>
  )
}