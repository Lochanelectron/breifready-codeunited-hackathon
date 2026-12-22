
import { useState } from 'react'
import Clarifications from './Clarifications'
import BriefToolbar, { type Tone } from './BriefToolbar'
import { getBrief, isMock, type BriefResponse } from './api'
import RequestTools, { type Attachment } from './RequestTools'
import { VoiceInput, ReadAloud } from './Voice'
import Mascot from './Mascot'

const panel = 'flex flex-col rounded-lg border border-slate-200 bg-white p-4'
const button = 'rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40'
const box = 'min-h-64 flex-1 resize-none rounded-md border border-slate-300 p-3 focus:outline-2 focus:outline-blue-600'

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
  const [friendly, setFriendly] = useState(false)
  const [attachment, setAttachment] = useState<Attachment | null>(null)

  const apply = (data: BriefResponse) => {
    setResult(data)
    setBrief(data.brief)
    setEdited(false)
    setPending(null)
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
      } else {
        const list = Object.entries(answers)
          .filter(([, a]) => a.trim())
          .map(([question, answer]) => ({ question, answer }))
        const data = await getBrief(path, {
          request: result!.original_request, preferences, answers: list, consent_to_update: true,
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
    setAnswers({}); setEdited(false); setError('')
    setAttachment(null)
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className={`flex items-center justify-between border-b px-6 py-3 ${friendly ? 'border-amber-300 bg-amber-100' : 'border-slate-200 bg-white'}`}>
        <h1 className="text-lg font-semibold">BriefReady</h1>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={friendly} onChange={(e) => setFriendly(e.target.checked)} />
          Friendly mode
        </label>
      </header>

      <main className="grid flex-1 gap-4 p-4 lg:grid-cols-2">
        <section className={panel}>
          <label htmlFor="request" className="mb-2 font-medium">Your request</label>
          <textarea id="request" value={request} onChange={(e) => setRequest(e.target.value)}
            maxLength={12000} placeholder="Describe what you need, in your own words." className={box} />
                      <RequestTools request={request} onRequest={setRequest}
            attachment={attachment} onAttachment={setAttachment} />
                      <VoiceInput onText={(t) => setRequest((r) => (r ? `${r} ${t}` : t).slice(0, 12000))} />
          <div className="mt-3 flex justify-end gap-2">
            <button className={`${button} border border-slate-300`} disabled={loading} onClick={clear}>Clear</button>
            <button className={`${button} bg-blue-600 text-white`} disabled={loading || !request.trim()} onClick={() => run('analyze')}>
              {loading ? 'Working…' : 'Generate brief'}
            </button>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        </section>

        <section className={panel}>
          <label htmlFor="brief" className="mb-2 font-medium">Generated brief{isMock && ' (sample mode)'}</label>
          <BriefToolbar brief={brief} tone={tone} wordLimit={wordLimit} onTone={setTone} onWordLimit={setWordLimit} />
                    <ReadAloud text={brief} />
          <textarea id="brief" value={brief} onChange={(e) => { setBrief(e.target.value); setEdited(true) }}
            placeholder="Your brief will appear here." className={box} />

          {pending && (
            <div className="mt-3 rounded-md border border-amber-400 p-3 text-sm">
              <p className="font-medium">Review the new version. Your current text is above.</p>
              <pre className="my-2 whitespace-pre-wrap font-sans">{pending.brief}</pre>
              <button className={`${button} bg-blue-600 text-white`} onClick={() => apply(pending)}>Use new</button>
              <button className={`${button} ml-2 border border-slate-300`} onClick={() => setPending(null)}>Keep current</button>
            </div>
          )}

          {result && (
            <>
              <ul className="mt-4 space-y-1 text-sm">
                {result.requirements.map((r, i) => (
                  <li key={i}>
                    <span className="font-medium capitalize">{r.status}:</span> {r.description}
                    {r.quote && <span className="text-slate-500"> (“{r.quote}”)</span>}
                  </li>
                ))}
              </ul>
              <Clarifications questions={result.questions} loading={loading} answers={answers}
                onChange={(q, a) => setAnswers({ ...answers, [q]: a })} onRegenerate={() => run('refine')} />
            </>
          )}
        </section>
      </main>

            <footer className={`px-6 py-3 text-xs text-slate-500 ${friendly ? 'pb-48' : ''}`}>BriefReady</footer>
      {friendly && !error && <Mascot loading={loading} questionCount={result ? result.questions.length : null} />}
    </div>
  )
}