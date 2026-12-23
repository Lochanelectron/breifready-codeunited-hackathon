import { useEffect, useRef, useState } from 'react'
import type { Question } from './api'
import mascot from './assets/mascot.png'

type Props = {
  questions: Question[]
  friendly: boolean
  answers: Record<string, string>
  onChange: (question: string, answer: string) => void
  onSubmit: () => void
  onClose: () => void
}

const jokes = [
  "One tiny clarification and we're golden.",
  "My coffee's still warm. Perfect time for a question.",
  "I could guess, but my eraser would get tired.",
  'Look at us, communicating like professionals!',
]

const btn = 'rounded-md border border-light-outline-variant px-4 py-2 text-sm font-medium disabled:opacity-40'

export default function Clarifications({ questions, friendly, answers, onChange, onSubmit, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  const { question, field_type, priority, choices = [] } = questions[step]
  const value = answers[question] ?? ''
  const isDeadline = field_type === 'date' && /deadline|due|completion|delivery|launch|target date|by when/i.test(question)
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
  const past = isDeadline && /^\d{4}-\d{2}-\d{2}$/.test(value) && value < today
  const last = step === questions.length - 1
  const hasAnswer = Object.values(answers).some((a) => a.trim())

  return (
    <dialog ref={ref} onClose={onClose} aria-label="Missing information"
      className="clarification-dialog m-auto w-[min(92vw,32rem)] rounded-xl p-6">
      <div className="flex items-center justify-between text-sm text-light-on-surface-variant">
        <span>Question {step + 1} of {questions.length}</span>
        <button aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <progress value={step + 1} max={questions.length} className="clarification-progress h-2 w-full" />

      {friendly && (
        <div className="mt-3 flex items-center gap-3">
          <img src={mascot} alt="" className="w-20" />
          <p className="rounded-lg bg-light-secondary-container p-3 text-sm">{priority === 'high' ? 'This decision can affect the entire brief. Confirm it first if you can.' : field_type === 'date' ? 'Use an exact date when you know it; skipping is better than guessing.' : jokes[step % jokes.length]}</p>
        </div>
      )}

      <p className="text-xs uppercase tracking-wide text-light-on-surface-variant mt-3">{priority} priority</p>
      <p id="question" className="mt-4 font-medium">{question}</p>

      {field_type === 'choice' && (
        <div className="mt-2 flex flex-wrap gap-2">
          {choices.map((c) => (
            <button key={c} aria-pressed={value === c} onClick={() => onChange(question, c)}
              className={`${btn} ${value === c ? 'choice-selected' : ''}`}>
              {c}
            </button>
          ))}
        </div>
      )}

      <input key={question} autoFocus aria-labelledby="question" maxLength={2000}
        type={field_type === 'choice' ? 'text' : field_type}
        placeholder={field_type === 'choice' ? 'Other' : 'Your answer'}
        value={choices.includes(value) ? '' : value}
        onChange={(e) => onChange(question, e.target.value)}
        className="mt-2 w-full rounded-md border border-slate-300 p-2" />

      {past && <p role="alert" className="mt-2 text-sm text-light-error">This deadline is in the past. Please confirm the intended year; it will remain unclear in the brief.</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {step > 0 && <button className={`${btn} mr-auto`} onClick={() => setStep(step - 1)}>Back</button>}
        <button className={btn}
          onClick={() => { onChange(question, ''); if (last) onClose(); else setStep(step + 1) }}>
          {last ? 'Skip and close' : 'Skip'}
        </button>
        <button className={`${btn} season-primary`} disabled={last ? !hasAnswer : !value.trim()}
          onClick={() => (last ? onSubmit() : setStep(step + 1))}>
          {last ? 'Update brief' : 'Next'}
        </button>
      </div>
    </dialog>
  )
}