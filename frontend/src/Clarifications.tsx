import type { Question } from './api'

type Props = {
  questions: Question[]
  loading: boolean
  answers: Record<string, string>
  onChange: (question: string, answer: string) => void
  onRegenerate: () => void
}

const input = 'mt-1 w-full rounded-md border border-slate-300 p-2 focus:outline-2 focus:outline-blue-600'

export default function Clarifications({ questions, loading, answers, onChange, onRegenerate }: Props) {
  const hasAnswer = Object.values(answers).some((a) => a.trim())

  return (
    <div className="mt-4 border-t border-slate-200 pt-4">
      <h2 className="mb-3 font-medium">Missing information</h2>
      {questions.map(({ question, field_type, choices = [] }) => {
        const value = answers[question] ?? ''
        return (
          <fieldset key={question} className="mb-3 text-sm">
            <legend>{question}</legend>
            {field_type === 'choice' ? (
              <>
                {[...choices, ''].map((c) => (
                  <label key={c} className="mr-4 inline-flex items-center gap-1 py-1">
                    <input type="radio" name={question} checked={value === c} onChange={() => onChange(question, c)} />
                    {c || 'Not sure / skip'}
                  </label>
                ))}
                <input
                  aria-label={`Other answer: ${question}`}
                  placeholder="Other"
                  maxLength={2000}
                  value={choices.includes(value) ? '' : value}
                  onChange={(e) => onChange(question, e.target.value)}
                  className={input}
                />
              </>
            ) : (
              <input
                aria-label={question}
                type={field_type}
                maxLength={2000}
                value={value}
                onChange={(e) => onChange(question, e.target.value)}
                className={input}
              />
            )}
          </fieldset>
        )
      })}
      <button
        disabled={!hasAnswer || loading}
        onClick={onRegenerate}
        className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        Update brief
      </button>
    </div>
  )
}