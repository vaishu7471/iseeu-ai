import type { Language } from './copy'

interface Recognition extends EventTarget {
  lang: string
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}

const browser = globalThis as typeof globalThis & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}

export const RecognitionAPI = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
export const speech = browser.speechSynthesis as SpeechSynthesis | undefined
export const locales = { te: 'te-IN', en: 'en-IN' }

export function voiceFor(language: Language, voices = speech?.getVoices() ?? []) {
  const locale = locales[language].toLowerCase()
  const exactVoice = voices.find(voice => voice.lang.toLowerCase().replaceAll('_', '-') === locale)
  return exactVoice ?? voices.find(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === language)
}

export type PlaybackError = 'noVoice' | 'speechError' | 'audioBlocked'
type SpeechLine = { text: string; language: Language }

function playNative(
  synthesis: SpeechSynthesis,
  line: SpeechLine,
  voice: SpeechSynthesisVoice,
  signal: AbortSignal,
  rate: number,
) {
  return new Promise<void>((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(line.text)
    utterance.lang = locales[line.language]
    utterance.voice = voice
    utterance.rate = rate
    const abort = () => {
      finish()
      synthesis.cancel()
    }
    function finish(error?: string) {
      signal.removeEventListener('abort', abort)
      utterance.onend = null
      utterance.onerror = null
      if (error) reject(error)
      else resolve()
    }
    signal.addEventListener('abort', abort, { once: true })
    utterance.onend = () => finish()
    utterance.onerror = event => finish(event.error)
    try {
      synthesis.speak(utterance)
    } catch {
      finish('synthesis-failed')
    }
  })
}

function playAudio(audio: HTMLAudioElement, blob: Blob, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    let finished = false
    const abort = () => finish()
    function finish(error?: unknown) {
      if (finished) return
      finished = true
      signal.removeEventListener('abort', abort)
      audio.onended = null
      audio.onerror = null
      audio.pause()
      audio.removeAttribute('src')
      URL.revokeObjectURL(url)
      if (error) reject(error)
      else resolve()
    }
    signal.addEventListener('abort', abort, { once: true })
    audio.onended = () => finish()
    audio.onerror = () => finish(new Error('Invalid audio'))
    audio.src = url
    audio.play().catch(error => {
      if (!signal.aborted) finish(error)
    })
  })
}

export function createPlayback(onError: (error: PlaybackError | null) => void, synthesis = speech) {
  const queue: SpeechLine[] = []
  let active: { controller: AbortController; line: SpeechLine } | null = null
  let cached: { text: string; blob: Blob } | null = null
  let loading = false
  let currentAudio: HTMLAudioElement | null = null
  let rate = 1

  async function native(line: SpeechLine, signal: AbortSignal) {
    const voice = voiceFor(line.language, synthesis?.getVoices() ?? [])
    if (!synthesis || !voice) {
      onError(line.language === 'en' ? 'noVoice' : 'speechError')
      return
    }
    try {
      await playNative(synthesis, line, voice, signal, rate)
    } catch (error) {
      if (signal.aborted || error === 'canceled' || error === 'interrupted') return
      if (error === 'not-allowed') onError('audioBlocked')
      else throw error
    }
  }

  async function play(line: SpeechLine, signal: AbortSignal) {
    if (line.language === 'en') return native(line, signal)

    // Keep the latest clip in memory for replay and speed changes.
    let blob = cached?.text === line.text ? cached.blob : undefined
    if (!blob) {
      loading = true
      try {
        const response = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: line.text }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(22_000)]),
        })
        const type = response.headers.get('Content-Type')
        if (!response.ok || (type !== 'audio/mpeg' && type !== 'audio/wav')) {
          throw new Error('Telugu synthesis failed')
        }
        blob = await response.blob()
        if (signal.aborted) return
        cached = { text: line.text, blob }
      } catch {
        if (!signal.aborted) {
          loading = false
          await native(line, signal)
        }
        return
      } finally {
        if (!signal.aborted) loading = false
      }
    }
    const audio = new Audio()
    currentAudio = audio
    audio.playbackRate = rate
    try {
      await playAudio(audio, blob, signal)
    } finally {
      if (currentAudio === audio) currentAudio = null
    }
  }

  async function drain() {
    if (active) return
    const line = queue.shift()
    if (!line) return
    const controller = new AbortController()
    active = { controller, line }
    onError(null)
    try {
      await play(line, controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) {
        onError(error instanceof DOMException && error.name === 'NotAllowedError' ? 'audioBlocked' : 'speechError')
      }
    } finally {
      if (active?.controller === controller) {
        active = null
        void drain()
      }
    }
  }

  function stop() {
    queue.length = 0
    active?.controller.abort()
    active = null
    loading = false
  }

  function say(text: string, language: Language) {
    const previous = queue.at(-1) ?? active?.line
    if (previous?.text === text && previous.language === language) return
    queue.push({ text, language })
    void drain()
  }

  return {
    say,
    replay(text: string, language: Language) {
      if (loading && active?.line.text === text && active.line.language === language) return
      stop()
      say(text, language)
    },
    setRate(value: number) {
      rate = value
      if (currentAudio) currentAudio.playbackRate = rate
    },
    stop,
  }
}
