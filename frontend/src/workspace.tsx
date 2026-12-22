import { createRoot } from 'react-dom/client'
import { extractFile, fixGrammar, getBrief, transcribe, type BriefResponse } from './api'
import type { Tone } from './BriefToolbar'
import mascot from './assets/mascot.png'
import Clarifications from './Clarifications'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const request = $<HTMLTextAreaElement>('request-input')
const editor = $('editable-brief')
const list = $('requirements-list')
const toggle = $('friendly-mode-toggle')
const generate = $<HTMLButtonElement>('btn-generate')
const file = $<HTMLInputElement>('file-input')

// keep one row and one question card as templates, then remove the demo content
const row = list.querySelector('li')!.cloneNode(true) as HTMLElement
const count = list.previousElementSibling?.querySelector('span:last-child')
const questionBox = $('clarification-panel').querySelector<HTMLElement>('.space-y-gutter-sm')!
const card = questionBox.firstElementChild!.cloneNode(true) as HTMLElement

let result: BriefResponse | null = null
let answers: Record<string, string> = {}
let context = ''
let edited = false
let friendly = false
let popup = false
let busy = false
let version = 0

const root = createRoot(document.body.appendChild(document.createElement('div')))

const say = (text: string) => { $('friendly-comment').textContent = text }
const fail = (e: unknown) => {
  $('request-error-text').textContent = e instanceof Error ? e.message : 'Something went wrong.'
  $('request-error-banner').hidden = false
}
const words = () => {
  const n = editor.innerText.match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu)?.length ?? 0
  $('word-count').textContent = `${n} ${n === 1 ? 'word' : 'words'}`
}

const answered = () => Object.entries(answers).filter(([, a]) => a.trim())
const labelButton = () => {
  $('answer-btn-label').textContent = answered().length ? 'Update brief' : 'Answer questions'
  $<HTMLButtonElement>('btn-answer-questions').disabled = busy || !result?.questions.length
}

function renderPopup() {
  root.render(popup && result?.questions.length ? (
    <Clarifications key={version} questions={result.questions} friendly={friendly} answers={answers}
      onChange={(q, a) => { answers = { ...answers, [q]: a }; renderQuestions(); renderPopup() }}
      onSubmit={() => { popup = false; renderPopup(); run('refine') }}
      onClose={() => { popup = false; renderPopup() }} />
  ) : null)
}

function renderQuestions() {
  const questions = result?.questions ?? []
  if (questionBox.dataset.version !== String(version)) {
    questionBox.dataset.version = String(version)
    questionBox.replaceChildren(...questions.map((q, i) => {
      const el = card.cloneNode(true) as HTMLElement
      const label = el.querySelector('label')!
      const input = el.querySelector('input')!
      input.id = label.htmlFor = `q-${i}`
      input.type = q.field_type === 'choice' ? 'text' : q.field_type
      input.placeholder = q.choices?.join(' / ') ?? 'Your answer (optional)'
      input.maxLength = 2000
      label.textContent = `${i + 1}. ${q.question}`
      input.oninput = () => { answers[q.question] = input.value; labelButton() }
      if (q.choices?.length) {
        const options = document.createElement('datalist')
        options.id = `list-${i}`
        options.append(...q.choices.map((c) => new Option(c)))
        input.setAttribute('list', options.id)
        el.append(options)
      }
      return el
    }))
  }
  questionBox.querySelectorAll('input').forEach((input, i) => { input.value = answers[questions[i].question] ?? '' })
  $('clarification-status').textContent = `${questions.length} open`
  labelButton()
}

function renderResult() {
  editor.replaceChildren(...(result?.brief.split(/\n{2,}/) ?? []).map((text) => {
    const p = document.createElement('p')
    p.className = 'whitespace-pre-wrap'
    p.textContent = text
    return p
  }))
  const styles = {
    confirmed: ['bg-success-container text-on-success-container', 'check_circle'],
    unclear: ['bg-warning-container text-on-warning-container', 'help'],
    missing: ['bg-light-error-container text-light-on-error-container', 'error'],
  }
  list.replaceChildren(...(result?.requirements ?? []).map((r) => {
    const li = row.cloneNode(true) as HTMLElement
    const [text, badge] = Array.from(li.children) as HTMLElement[]
    const [color, icon] = styles[r.status]
    text.textContent = r.description
    text.title = r.quote
    badge.className = `shrink-0 inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-sm ${color}`
    badge.children[0].textContent = icon
    badge.children[1].textContent = r.status[0].toUpperCase() + r.status.slice(1)
    return li
  }))
  if (count) count.textContent = `${result?.requirements.length ?? 0} items`
  words()
  renderQuestions()
}

async function run(path: 'analyze' | 'refine') {
  if (busy) return
  const source = path === 'refine' ? result!.original_request : request.value.trim() || (context && 'See the attached file.')
  if (!source) return fail(new Error('Enter a request or attach a file before generating a brief.'))
  if (path === 'analyze' && edited && !confirm('This will replace your edits. Continue?')) return
  busy = generate.disabled = true
  $('request-error-banner').hidden = true
  $('generate-spinner').hidden = false
  $('generate-label').textContent = 'Generating...'
  labelButton()
  say('Sharpening up your brief…')
  try {
    const chosen = Number({ short: 100, standard: 250, detailed: 500 }[$<HTMLSelectElement>('select-length').value] ?? 250)
    const data = await getBrief(path, {
      request: source,
      attachment_context: context,
      preferences: { tone: $<HTMLSelectElement>('select-tone').value as Tone, word_limit: chosen, friendly: false },
      ...(path === 'refine' && { answers: answered().map(([question, answer]) => ({ question, answer })), consent_to_update: true }),
    })
    const lost = path === 'refine' && result!.requirements.some((r) => r.status === 'confirmed' &&
      !data.requirements.some((n) => n.status === 'confirmed' && n.description === r.description))
    if (!(lost || (path === 'refine' && edited)) || confirm(`Replace your current brief with this?\n\n${data.brief}`)) {
      result = data
      edited = false
      version++
      if (path === 'analyze') { answers = {}; popup = true }
      renderResult()
      renderPopup()
    }
    say(result?.questions.length ? 'A few loose ends. My pencil is ready!' : "That's looking brief-ready. Coffee break?")
  } catch (e) {
    fail(e)
    say('')
  } finally {
    busy = generate.disabled = false
    $('generate-spinner').hidden = true
    $('generate-label').textContent = 'Generate brief'
    labelButton()
  }
}

toggle.onclick = () => {
  friendly = !friendly
  toggle.setAttribute('aria-checked', String(friendly))
  for (const c of ['bg-light-surface-container-high', 'border-light-outline']) toggle.classList.toggle(c, !friendly)
  for (const c of ['bg-light-primary', 'border-light-primary']) toggle.classList.toggle(c, friendly)
  const thumb = $('friendly-mode-thumb').classList
  thumb.toggle('translate-x-0.5', !friendly)
  thumb.toggle('bg-light-on-surface-variant', !friendly)
  thumb.toggle('translate-x-4', friendly)
  thumb.toggle('bg-light-on-primary', friendly)
  $('friendly-assistant-bar').hidden = !friendly
  renderPopup()
}

generate.onclick = () => run('analyze')
$('btn-answer-questions').onclick = () => {
  if (answered().length) return run('refine')
  popup = true
  renderPopup()
}
editor.oninput = () => { edited = true; words() }

$('btn-clear').onclick = () => {
  if (busy) return
  request.value = context = file.value = ''
  result = null
  answers = {}
  edited = popup = false
  version++
  $('attachment-pill').hidden = $('request-error-banner').hidden = true
  renderResult()
  renderPopup()
}

$('btn-attach').onclick = () => file.click()
$('btn-remove-attachment').onclick = () => { context = file.value = ''; $('attachment-pill').hidden = true }
file.onchange = async () => {
  const chosen = file.files?.[0]
  if (!chosen) return
  try {
    if (chosen.size > 3 * 1024 * 1024) throw new Error('Files must be 3 MB or smaller.')
    const data = await extractFile(chosen)
    if (!confirm(`Use this text from the file?${data.truncated ? ' (shortened)' : ''}\n\n${data.context.slice(0, 1000)}`)) return
    context = data.context
    $('attachment-name').textContent = chosen.name
    $('attachment-pill').hidden = false
  } catch (e) { fail(e) } finally { file.value = '' }
}

$('btn-grammar').onclick = async () => {
  const before = request.value
  if (!before.trim()) return
  try {
    const { text } = await fixGrammar(before)
    if (request.value === before && confirm(`Use this version?\n\n${text}`)) request.value = text
  } catch (e) { fail(e) }
}

let recorder: MediaRecorder | null = null
$('btn-voice').onclick = async () => {
  if (recorder?.state === 'recording') return recorder.stop()
  if (!confirm('Your recording will be sent to a cloud service to be transcribed. Click the button again to stop. Continue?')) return
  const label = $('btn-voice').querySelector('span:last-child')!
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const rec = (recorder = new MediaRecorder(stream))
    const chunks: Blob[] = []
    const timer = setTimeout(() => rec.state === 'recording' && rec.stop(), 60000)
    rec.ondataavailable = (e) => chunks.push(e.data)
    rec.onstop = async () => {
      clearTimeout(timer)
      stream.getTracks().forEach((t) => t.stop())
      label.textContent = 'Voice typing'
      try {
        const text = await transcribe(new Blob(chunks, { type: rec.mimeType }))
        request.value = `${request.value} ${text}`.trim()
      } catch (e) { fail(e) }
    }
    rec.start()
    label.textContent = 'Stop recording'
  } catch { fail(new Error('Microphone unavailable. Type instead.')) }
}

$('btn-read-aloud').onclick = () => {
  if (speechSynthesis.speaking) return speechSynthesis.cancel()
  speechSynthesis.speak(new SpeechSynthesisUtterance(editor.innerText))
}
$('btn-copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(editor.innerText)
    $('copy-toast').hidden = false
    setTimeout(() => { $('copy-toast').hidden = true }, 1600)
  } catch { fail(new Error('Copy failed.')) }
}

request.value = ''
renderResult()
say('Tell me the idea. I have coffee.')
$('friendly-assistant-bar').querySelector('svg')!.parentElement!.replaceWith(
  Object.assign(document.createElement('img'), {
    src: mascot,
    alt: 'Pencil mascot',
    className: 'w-14 h-14 object-contain shrink-0 rounded bg-white',
  }),
)
