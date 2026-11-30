import type { Language } from './copy.ts'
import { locales } from './speech.ts'

interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  processLocally?: boolean
  onstart: (() => void) | null
  onspeechend: (() => void) | null
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}

interface RecognitionConstructor {
  new (): Recognition
  available?: (options: { langs: string[]; processLocally: boolean }) => Promise<string>
}

const browser = globalThis as typeof globalThis & {
  SpeechRecognition?: RecognitionConstructor
  webkitSpeechRecognition?: RecognitionConstructor
}
export const RecognitionAPI = browser.SpeechRecognition ?? browser.webkitSpeechRecognition

const errors = {
  'not-allowed': 'voicePermission',
  'audio-capture': 'voiceInput',
  'no-speech': 'voiceSilence',
  'language-not-supported': 'voiceLanguage',
  'service-not-allowed': 'voiceService',
  network: 'voiceNetwork',
} as const

export type RecognitionError = typeof errors[keyof typeof errors] | 'voiceError' | 'voiceTimeout' | 'voiceTranscriber' | 'voiceNoSignal' | 'voiceDeviceUnavailable'
export type RecognitionStatus = 'voiceStarting' | 'voiceListening' | 'voiceProcessing' | 'voiceRetry' | 'voiceRecording'

export async function recognize(
  language: Language,
  signal: AbortSignal,
  onStatus: (status: RecognitionStatus) => void,
  API = RecognitionAPI,
  timeout = 15_000,
): Promise<{ transcript: string } | { error: RecognitionError } | null> {
  if (!API || signal.aborted) return null
  const Constructor = API
  const locale = locales[language]

  function attempt(local: boolean) {
    return new Promise<{ transcript: string; reason: string }>(resolve => {
      let current: Recognition | undefined
      let transcript = ''
      let finished = false
      const cancel = () => finish('aborted', true)
      const timer = setTimeout(() => finish('timeout', true), timeout)
      function finish(reason: string, abort = false) {
        if (finished) return
        finished = true
        clearTimeout(timer)
        signal.removeEventListener('abort', cancel)
        if (current) {
          current.onstart = current.onspeechend = current.onresult = current.onerror = current.onend = null
          if (abort) {
            try {
              current.abort()
            } catch {
              // The browser may already have closed the recognition session.
            }
          }
        }
        resolve({ transcript, reason })
      }
      signal.addEventListener('abort', cancel, { once: true })
      onStatus(local ? 'voiceRetry' : 'voiceStarting')
      try {
        current = new Constructor()
        current.lang = locale
        current.continuous = false
        current.interimResults = false
        if (local) current.processLocally = true
        current.onstart = () => onStatus('voiceListening')
        current.onspeechend = () => onStatus('voiceProcessing')
        current.onresult = ({ results }) => {
          transcript = Array.from(results).filter(result => result.isFinal)
            .map(result => result[0].transcript.trim()).filter(Boolean).join(' ').slice(0, 500).trim()
        }
        current.onerror = ({ error }) => finish(error, true)
        current.onend = () => finish('no-speech')
        current.start()
      } catch (error) {
        finish(error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)
          ? 'not-allowed' : 'unknown')
      }
    })
  }

  let result = await attempt(false)
  if (signal.aborted) return null
  if (!result.transcript && API.available && ['network', 'language-not-supported', 'service-not-allowed'].includes(result.reason)) {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const availability = await Promise.race([
        API.available({ langs: [locale], processLocally: true }),
        new Promise(resolve => { timer = setTimeout(resolve, 1500) }),
      ])
      if (availability === 'available' && !signal.aborted) result = await attempt(true)
    } catch {
      // Some browsers expose the availability API but block it by policy.
    } finally {
      clearTimeout(timer)
    }
  }
  if (signal.aborted) return null
  if (result.transcript) return { transcript: result.transcript }
  return { error: result.reason === 'timeout' ? 'voiceTimeout'
    : Object.hasOwn(errors, result.reason) ? errors[result.reason as keyof typeof errors] : 'voiceError' }
}
