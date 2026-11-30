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
  if (exactVoice || language === 'te') return exactVoice
  return voices.find(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === 'en')
}
