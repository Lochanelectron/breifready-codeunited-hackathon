import { useState } from 'react'
import mascot from './assets/mascot.png'

type Props = { loading: boolean; questionCount: number | null }

export default function Mascot({ loading, questionCount }: Props) {
  const [dismissed, setDismissed] = useState('')

  const message = loading ? 'Sharpening up your brief…'
    : questionCount === null ? 'Tell me the idea. I have coffee.'
    : questionCount > 0 ? 'A few loose ends. My pencil is ready!'
    : "That's looking brief-ready. Coffee break?"

  return (
    <aside className="fixed bottom-4 right-4 flex flex-col items-end gap-1">
      {dismissed !== message && (
        <div role="status" className="flex max-w-52 items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-slate-900">
          <p>{message}</p>
          <button aria-label="Dismiss message" onClick={() => setDismissed(message)}>✕</button>
        </div>
      )}
      <img src={mascot} alt="Pencil mascot holding coffee and paper"
        className="w-20 rounded-lg bg-white p-1 shadow sm:w-28" />
    </aside>
  )
}