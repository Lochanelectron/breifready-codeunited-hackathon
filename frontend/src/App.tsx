import { useState } from 'react'
import Clarifications from './Clarifications'
import BriefToolbar, { type Tone } from './BriefToolbar'

const panel = 'flex flex-col rounded-lg border border-slate-200 bg-white p-4'
const button = 'rounded-md px-4 py-2 text-sm font-medium disabled:opacity-40'

export default function App() {
  const [request, setRequest] = useState('')
  const [brief, setBrief] = useState('')

    const [answers, setAnswers] = useState<Record<string, string>>({})
  const [edited, setEdited] = useState(false)
  const [tone, setTone] = useState<Tone>('professional')
  const [wordLimit, setWordLimit] = useState(250)

  const generate = () => {
    if (edited && !window.confirm('This will replace your edits. Continue?')) return
    const added = Object.entries(answers)
      .filter(([, a]) => a.trim())
      .map(([q, a]) => `\n- ${q} ${a.trim()}`)
      .join('')
    setBrief(`SAMPLE DATA (not AI output)\n\nObjective\n- A website for a clothing business\n\nRequirements\n- Modern design\n- Works on phones${added ? `\n\nYour answers${added}` : ''}`)
    setEdited(false)
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-6 py-3">
        <h1 className="text-lg font-semibold">BriefReady</h1>
      </header>

      <main className="grid flex-1 gap-4 p-4 lg:grid-cols-2">
        <section className={panel}>
          <label htmlFor="request" className="mb-2 font-medium">Your request</label>
          <textarea
            id="request"
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            maxLength={12000}
            placeholder="Describe what you need, in your own words."
            className="min-h-64 flex-1 resize-none rounded-md border border-slate-300 p-3 focus:outline-2 focus:outline-blue-600"
          />
          <div className="mt-3 flex justify-end gap-2">
            <button className={`${button} border border-slate-300`} onClick={() => { setRequest(''); setBrief(''); setAnswers({}); setEdited(false) }}>
              Clear
            </button>
            <button className={`${button} bg-blue-600 text-white`} disabled={!request.trim()} onClick={generate}>
              Generate brief
            </button>
          </div>
        </section>

        <section className={panel}>
          <label htmlFor="brief" className="mb-2 font-medium">Generated brief</label>
                    <BriefToolbar
            brief={brief}
            tone={tone}
            wordLimit={wordLimit}
            onTone={setTone}
            onWordLimit={setWordLimit}
          />
          <textarea
            id="brief"
            value={brief}
            onChange={(e) => { setBrief(e.target.value); setEdited(true) }}
            placeholder="Your brief will appear here."
            className="min-h-64 flex-1 resize-none rounded-md border border-slate-300 p-3 focus:outline-2 focus:outline-blue-600"
          />
          
                    {brief && (
            <Clarifications
              answers={answers}
              onChange={(q, a) => setAnswers({ ...answers, [q]: a })}
              onRegenerate={generate}
            />
          )}
        </section>
      </main>

      <footer className="px-6 py-3 text-xs text-slate-500">BriefReady</footer>
    </div>
  )
}