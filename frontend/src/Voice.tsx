import { useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { isMock, transcribe } from './api'

const btn = 'rounded-md border border-slate-300 px-3 py-1 text-sm disabled:opacity-40'

export function VoiceInput({ onText }: { onText: (text: string) => void }) {
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'working'>('idle')
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const recorder = useRef<MediaRecorder | null>(null)

  const start = async () => {
    setError('')
    if (isMock) return setError('Voice typing needs the server. Type instead.')
    if (!window.confirm('Your recording will be sent to a cloud service to be transcribed. Continue?')) return
    setState('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream)
      const chunks: Blob[] = []
      const timer = setTimeout(() => rec.state === 'recording' && rec.stop(), 60000)
      rec.ondataavailable = (e) => chunks.push(e.data)
      rec.onstop = async () => {
        clearTimeout(timer)
        stream.getTracks().forEach((t) => t.stop())
        setState('working')
        try {
          const audio = new Blob(chunks, { type: rec.mimeType })
          if (audio.size > 3 * 1024 * 1024) throw new Error('Recording is too large.')
          setDraft(await transcribe(audio))
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Transcription failed.')
        }
        setState('idle')
      }
      recorder.current = rec
      rec.start()
      setState('recording')
    } catch {
      setState('idle')
      setError('Microphone unavailable. Type instead.')
    }
  }

  return (
    <div className="mt-2">
      {state === 'recording' ? (
        <button className={`${btn} text-red-700`} onClick={() => recorder.current?.stop()}>● Stop recording</button>
      ) : (
        <button className={btn} disabled={state !== 'idle'} onClick={start}>
         {state === 'working' ? 'Transcribing…' : <><Mic size={16} />Voice typing</>}
        </button>
      )}
      {error && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      {draft && (
        <div className="mt-2">
          <textarea aria-label="Transcript" value={draft} onChange={(e) => setDraft(e.target.value)}
            className="h-20 w-full rounded-md border border-slate-300 p-2 text-sm" />
          <button className={btn} onClick={() => { onText(draft); setDraft('') }}>Add to request</button>
          <button className={`${btn} ml-2`} onClick={() => setDraft('')}>Discard</button>
        </div>
      )}
    </div>
  )
}

export function ReadAloud({ text }: { text: string }) {
  if (!('speechSynthesis' in window)) return null
  const play = () => {
    speechSynthesis.cancel()
    speechSynthesis.speak(new SpeechSynthesisUtterance(text))
  }
  return (
    <div className="mb-2 flex gap-2">
      <button className={btn} disabled={!text} onClick={play}>Read aloud</button>
      <button className={btn} onClick={() => speechSynthesis.cancel()}>Stop</button>
    </div>
  )
}