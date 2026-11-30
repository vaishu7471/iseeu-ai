import { useRef, useState, type FormEvent } from 'react'
import { Phone } from 'lucide-react'
import { copy, type Language } from './copy'

const storageKey = 'iseeu-contact'
const phonePattern = /^\+?\d{7,15}$/

export default function Contact({ language }: { language: Language }) {
  const t = copy[language]
  const phoneInput = useRef<HTMLInputElement>(null)
  const [number, setNumber] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey) ?? ''
      return phonePattern.test(saved) ? saved : ''
    } catch {
      return ''
    }
  })
  const [draft, setDraft] = useState(number)
  const [feedback, setFeedback] = useState<'saved' | 'removed' | null>(null)
  const [error, setError] = useState<'invalidPhone' | 'storageError' | null>(null)

  function save(value: string) {
    setFeedback(null)
    setError(null)
    if (value && !phonePattern.test(value)) {
      setError('invalidPhone')
      return
    }
    try {
      if (value) localStorage.setItem(storageKey, value)
      else localStorage.removeItem(storageKey)
      setNumber(value)
      setDraft(value)
      setFeedback(value ? 'saved' : 'removed')
      if (!value) phoneInput.current?.focus()
    } catch {
      setError('storageError')
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = draft.replace(/[\s().-]/g, '')
    if (!value) {
      setFeedback(null)
      setError('invalidPhone')
      return
    }
    save(value)
  }

  return (
    <section className="panel contact" id="contact" tabIndex={-1} aria-labelledby="contact-title">
      <h2 id="contact-title"><Phone aria-hidden="true" />{t.trusted}</h2>
      <p>{t.contactHelp}</p>
      <form onSubmit={submit}>
        <label htmlFor="phone">{t.phone}</label>
        <div className="controls">
          <input ref={phoneInput} id="phone" type="tel" autoComplete="tel" value={draft} onChange={event => setDraft(event.target.value)}
            aria-invalid={error === 'invalidPhone'} aria-describedby={error ? 'contact-error' : undefined} />
          <button type="submit">{t.save}</button>
        </div>
      </form>
      {number && <div className="controls">
        <a className="button accent" href={`tel:${number}`}><Phone aria-hidden="true" />{t.call}</a>
        <button onClick={() => save('')}>{t.remove}</button>
      </div>}
      <div role="status">{feedback && t[feedback]}</div>
      <div role="alert" id="contact-error">{error && <p className="error">{t[error]}</p>}</div>
    </section>
  )
}
