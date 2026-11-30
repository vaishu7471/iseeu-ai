import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Aperture, AudioLines, Camera, ImageUp, Mic, Square, Volume2 } from 'lucide-react'
import { copy, features, analysisError, type Language, type Mode } from './copy'
import { createPlayback, type PlaybackError } from './speech'
import { recognize, RecognitionAPI, type RecognitionStatus } from './recognition'
import { canRecord, recordSpeech } from './recording'
import { voiceCommand } from './commands'
import { plainAnswer, retryDelay } from './response'
import Contact from './Contact'
import './style.css'

const languageStorageKey = 'iseeu-language'
type Message = keyof typeof copy.en
const languageOptions = { en: 'English', te: 'తెలుగు' } as const

function initialLanguage(): Language {
  try {
    return localStorage.getItem(languageStorageKey) === 'te' ? 'te' : 'en'
  } catch {
    return 'en'
  }
}

function App() {
  const [language, setLanguage] = useState(initialLanguage)
  const [mode, setMode] = useState<Mode>('scene')
  const [question, setQuestion] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [camera, setCamera] = useState<'off' | 'waiting' | 'on'>('off')
  const [answer, setAnswer] = useState<{ text: string; language: Language; mode: Mode } | null>(null)
  const [error, setError] = useState<{ message: Message; occurrence: number } | null>(null)
  const [audioError, setAudioError] = useState<PlaybackError | null>(null)
  const [speechRate, setSpeechRate] = useState(1)
  const [playback] = useState(() => createPlayback(setAudioError))
  const [status, setStatus] = useState<Message | null>(null)
  const [retryAt, setRetryAt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [voiceStatus, setVoiceStatus] = useState<RecognitionStatus | null>(null)
  const listening = voiceStatus !== null
  const recordingAvailable = window.isSecureContext && canRecord()
  const voiceAvailable = window.isSecureContext && (!!RecognitionAPI || recordingAvailable)
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([])
  const [microphone, setMicrophone] = useState('')
  const [inputLabel, setInputLabel] = useState('')
  const [inputLevel, setInputLevel] = useState(0)
  const [transcript, setTranscript] = useState('')
  const [autoRead, setAutoRead] = useState(true)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const recognition = useRef<AbortController | null>(null)
  const finishRecording = useRef<(() => void) | null>(null)
  const errorOccurrence = useRef(0)
  const request = useRef<AbortController | null>(null)
  const cameraSession = useRef(0)
  const cameraOpening = useRef<Promise<boolean> | null>(null)
  const retryDeadline = useRef(0)
  const speechLanguage = useRef(language)
  const audioEnabled = useRef(true)
  const t = copy[language]
  const currentAnswer = answer?.language === language ? answer : null

  useEffect(() => {
    if (!recordingAvailable) return
    const media = navigator.mediaDevices
    let active = true
    function refresh() {
      void media.enumerateDevices().then(devices => {
        if (active) setMicrophones(devices.filter(device => device.kind === 'audioinput' && device.deviceId !== 'default' && device.deviceId !== 'communications' && device.deviceId))
      }).catch(() => {})
    }
    refresh()
    media.addEventListener('devicechange', refresh)
    return () => {
      active = false
      media.removeEventListener('devicechange', refresh)
    }
  }, [recordingAvailable, inputLabel])

  useEffect(() => {
    document.documentElement.lang = language
    document.title = `ISEEU AI | ${copy[language].tagline}`
    document.querySelector('meta[name="description"]')?.setAttribute('content', copy[language].intro)
    try {
      localStorage.setItem(languageStorageKey, language)
    } catch {
      // The language still applies for this visit when storage is unavailable.
    }
  }, [language])
  useEffect(() => {
    fetch('/api/health').then(response => response.ok ? response.json() : null)
      .then(data => setConfigured(data?.ai_configured ?? null)).catch(() => {})
    return () => {
      cameraSession.current += 1
      stream.current?.getTracks().forEach(track => track.stop())
      request.current?.abort()
      recognition.current?.abort()
      playback.stop()
    }
  }, [playback])
  useEffect(() => {
    if (!retryAt) return
    const timer = window.setTimeout(() => {
      retryDeadline.current = 0
      setRetryAt(0)
    }, Math.max(0, retryAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [retryAt])
  useEffect(() => {
    if (!image) return
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  function cancelOperation() {
    request.current?.abort()
    request.current = null
    setBusy(false)
  }

  function changeLanguage(next: Language) {
    if (next === language) return
    cancelOperation()

    const activeRecognition = recognition.current
    recognition.current = null
    activeRecognition?.abort()
    finishRecording.current = null
    setVoiceStatus(null)
    setTranscript('')
    playback.stop()
    setAudioError(null)
    setStatus(null)
    speechLanguage.current = next
    setLanguage(next)
  }

  function announce(message: Message) {
    setStatus(message)
    if (audioEnabled.current && !recognition.current) playback.say(copy[speechLanguage.current][message], speechLanguage.current)
  }

  function fail(message: Message) {
    setStatus(null)
    setError({ message, occurrence: ++errorOccurrence.current })
    // The alert is the sole announcement channel for errors.
    playback.stop()
  }

  function startCamera(): Promise<boolean> {
    if (stream.current) return Promise.resolve(true)
    if (cameraOpening.current) return cameraOpening.current
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('cameraUnavailable')
      return Promise.resolve(false)
    }
    const session = ++cameraSession.current
    setCamera('waiting')
    announce('cameraWaiting')
    const opening = navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    }).then(media => {
      if (session !== cameraSession.current || !video.current) {
        media.getTracks().forEach(track => track.stop())
        return false
      }
      stream.current = media
      video.current.srcObject = media
      setCamera('on')
      announce('cameraReady')
      return true
    }).catch(() => {
      if (session === cameraSession.current) {
        setCamera('off')
        fail('cameraError')
      }
      return false
    }).finally(() => {
      if (cameraOpening.current === opening) cameraOpening.current = null
    })
    cameraOpening.current = opening
    return opening
  }

  function stopCamera() {
    if (cameraOpening.current) cancelOperation()
    cameraSession.current += 1
    cameraOpening.current = null
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
    setCamera('off')
    announce('cameraStopped')
  }

  function selectPhoto(file: File): boolean {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 8 * 1024 * 1024) {
      fail('invalidImage')
      return false
    }
    setAnswer(null)
    setError(null)
    setImage(file)
    announce('selected')
    return true
  }

  async function capturePhoto(signal: AbortSignal) {
    const source = video.current
    if (!source || !stream.current) return null
    const session = cameraSession.current
    for (let attempt = 0; attempt < 50 && source.readyState < 2; attempt += 1) {
      if (signal.aborted || session !== cameraSession.current) return null
      await new Promise(resolve => window.setTimeout(resolve, 100))
    }
    if (signal.aborted || session !== cameraSession.current) return null
    if (!source.videoWidth || source.readyState < 2) {
      fail('cameraNotReady')
      return null
    }
    const canvas = document.createElement('canvas')
    canvas.width = source.videoWidth
    canvas.height = source.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      fail('captureError')
      return null
    }
    context.drawImage(source, 0, 0)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.91))
    if (signal.aborted || session !== cameraSession.current) return null
    if (!blob) {
      fail('captureError')
      return null
    }
    return new File([blob], 'capture.jpg', { type: 'image/jpeg' })
  }

  function speak(result: NonNullable<typeof answer>, replay = false) {
    const warning = result.mode === 'currency' ? copy[result.language].currency : ''
    const text = [result.text || copy[result.language].noReadableText, warning].filter(Boolean).join(' ')
    if (replay) playback.replay(text, result.language)
    else playback.say(text, result.language)
  }

  async function run(task: { mode: Mode; question: string } | null, source: 'selected' | 'camera' | 'voice') {
    if (request.current || recognition.current) return
    if (task && Date.now() < retryDeadline.current) {
      fail('providerQuota')
      return
    }
    if (task?.mode === 'ask' && !task.question.trim()) {
      fail('needQuestion')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setStatus(null)
    setError(null)
    setAudioError(null)
    playback.stop()
    let timeout: number | undefined
    try {
      let photo = image
      if (source === 'camera' || (source === 'voice' && !photo)) {
        if (!await startCamera() || controller.signal.aborted) return
        photo = await capturePhoto(controller.signal)
        if (controller.signal.aborted || !photo || !selectPhoto(photo)) return
      }
      if (!task) return
      if (!photo) {
        fail('needImage')
        return
      }
      setAnswer(null)
      announce('analyzing')
      const data = new FormData()
      const feature = features.find(item => item.id === task.mode)!
      data.set('image', photo)
      data.set('language', language)
      if (feature.route === 'analyze') data.set('mode', task.mode)
      if (task.mode === 'ask') data.set('question', task.question.trim())
      timeout = window.setTimeout(() => controller.abort(), 55000)
      const response = await fetch(`/api/${feature.route}`, { method: 'POST', body: data, signal: controller.signal })
      if (request.current !== controller) return
      if (response.status === 429) {
        const deadline = Date.now() + retryDelay(response.headers.get('Retry-After'))
        retryDeadline.current = deadline
        setRetryAt(deadline)
        fail('providerQuota')
        return
      }
      const body = await response.json().catch(error => {
        if (!(error instanceof SyntaxError)) throw error
        return null
      })
      if (request.current !== controller) return
      if (!response.ok) {
        fail(analysisError(response.status, body?.detail))
        return
      }
      const emptyTranscription = task.mode === 'text' && body?.answer === ''
      const text = typeof body?.answer === 'string' ? plainAnswer(body.answer, task.mode === 'text') : ''
      if (!text && !emptyTranscription) {
        fail('providerAnswer')
        return
      }
      const result = { text, language, mode: task.mode }
      setAnswer(result)
      announce('analysisReady')
      if (audioEnabled.current) speak(result)
    } catch {
      if (request.current === controller) {
        fail(controller.signal.aborted ? 'analysisTimeout' : timeout === undefined ? 'captureError' : 'offline')
      }
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) {
        request.current = null
        setBusy(false)
      }
    }
  }

  function executeCommand(transcript: string) {
    setTranscript(transcript)
    const command = voiceCommand(transcript)
    switch (command.action) {
      case 'start': void startCamera(); break
      case 'stop': stopCamera(); break
      case 'capture': void run(null, 'camera'); break
      case 'analyze': void run({ mode, question }, 'voice'); break
      case 'captureAndAnalyze': void run({ mode, question }, 'camera'); break
      case 'feature':
        setMode(command.mode)
        if (command.mode === 'ask') setQuestion(command.question)
        void run(command, 'voice')
        break
    }
  }

  async function listen(record = false) {
    if (recognition.current) {
      if (finishRecording.current) {
        finishRecording.current()
        return
      }
      recognition.current.abort()
      recognition.current = null
      finishRecording.current = null
      setVoiceStatus(null)
      return
    }
    if (!voiceAvailable || request.current || cameraOpening.current) return
    setError(null)
    setStatus(null)
    setTranscript('')
    setInputLevel(0)
    setInputLabel('')
    playback.stop()
    const controller = new AbortController()
    recognition.current = controller
    const fallback = () => recordSpeech(language, controller.signal, setVoiceStatus, finish => {
      if (recognition.current === controller) finishRecording.current = finish
    }, {
      deviceId: microphone,
      onDevice: label => { if (recognition.current === controller) setInputLabel(label) },
      onLevel: level => { if (recognition.current === controller) setInputLevel(level) },
    })
    const useRecorder = record || !RecognitionAPI || !!microphone
    let result = useRecorder
      ? await fallback()
      : await recognize(language, controller.signal, setVoiceStatus)
    if (recordingAvailable && !useRecorder && result && 'error' in result &&
      result.error !== 'voicePermission' && !controller.signal.aborted) {
      result = await fallback()
    }
    if (recognition.current !== controller) return
    recognition.current = null
    finishRecording.current = null
    setVoiceStatus(null)
    if (result && 'transcript' in result) executeCommand(result.transcript)
    if (result && 'error' in result) fail(result.error)
  }

  return (
    <>
      <a className="skip" href="#main">{t.skip}</a>
      <header className="site-header">
        <div className="shell header-inner">
          <a className="brand" href="#main" lang="en"><Aperture aria-hidden="true" /><span>ISEEU <b>AI</b></span></a>
          <nav aria-label={t.assistant} className="flex flex-wrap gap-2">
            <a href="#main">{t.assistant}</a><a href="#contact">{t.trusted}</a>
          </nav>
          <fieldset className="language">
            <legend className="sr-only">{t.language}</legend>
            {(Object.keys(languageOptions) as Language[]).map(option => (
              <label key={option}>
                <input className="sr-only" type="radio" name="language" value={option}
                  lang={option} checked={language === option} onChange={() => changeLanguage(option)} />
                <span lang={option}>{languageOptions[option]}</span>
              </label>
            ))}
          </fieldset>
        </div>
      </header>

      <main className="shell" id="main" tabIndex={-1}>
        <section className="hero">
          <p className="tagline">{t.tagline}</p>
          <h1>{t.title}</h1>
          <p>{t.intro}</p>
        </section>
        {configured === false && <p className="notice">{t.unconfigured}</p>}

        <p id="media-privacy" className="muted mb-4 max-w-prose">{t.mediaPrivacy}</p>

        <div className="dashboard">
          <section className="panel" aria-labelledby="image-title">
            <h2 id="image-title"><Camera aria-hidden="true" />{t.image}</h2>
            <div className="viewfinder">
              <video ref={video} autoPlay muted playsInline hidden={camera !== 'on'} aria-label={t.image} />
              {camera !== 'on' && (preview
                ? <img src={preview} alt={t.captured} />
                : <div className="camera-empty"><Camera aria-hidden="true" /><span>{camera === 'waiting' ? t.cameraWaiting : t.emptyImage}</span></div>)}
              {camera === 'on' && preview && <img className="thumbnail" src={preview} alt={t.captured} />}
            </div>
            <div className="controls">
              <button onClick={camera === 'off' ? startCamera : stopCamera}
                disabled={listening || (busy && camera !== 'waiting')}>
                {camera === 'off' ? <Camera aria-hidden="true" /> : <Square aria-hidden="true" />}
                {camera === 'off' ? t.enable : t.close}
              </button>
              {camera === 'on' && <button className="accent" disabled={busy || listening} onClick={() => void run(null, 'camera')}>{t.capture}</button>}
              <label className="button upload"><ImageUp aria-hidden="true" />{t.upload}
                <input type="file" aria-describedby="image-formats" accept="image/jpeg,image/png,image/webp" disabled={busy || listening} onChange={event => {
                  const file = event.target.files?.[0]
                  if (file) selectPhoto(file)
                  event.target.value = ''
                }} />
              </label>
            </div>
            <p id="image-formats" className="muted formats">{t.formats}</p>
          </section>
          <section className="panel voice-panel" aria-labelledby="voice-title">
            <h2 id="voice-title"><AudioLines aria-hidden="true" />{t.voice}</h2>
            <p id="voice-help">{t.voiceHelp}</p>
            <button className={`mic ${listening ? 'listening' : ''}`} aria-label={voiceStatus === 'voiceRecording' ? t.voiceFinish : listening ? t.listening : t.mic}
              aria-describedby="voice-help voice-availability media-privacy" aria-disabled={!voiceAvailable || busy || camera === 'waiting'} onClick={() => void listen()}>
              {listening ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
            </button>
            {recordingAvailable && RecognitionAPI && <button
              aria-disabled={(listening && voiceStatus !== 'voiceRecording') || busy || camera === 'waiting'}
              aria-describedby="voice-availability media-privacy" onClick={() => {
                if (voiceStatus === 'voiceRecording' || !recognition.current) void listen(true)
              }}>{voiceStatus === 'voiceRecording' ? t.voiceFinish : t.voiceRecord}</button>}
            {recordingAvailable && <div className="microphone-input">
              <label htmlFor="microphone-device">{t.voiceDevice}</label>
              <select id="microphone-device" value={microphone} disabled={listening} onChange={event => {
                setMicrophone(event.target.value)
                setInputLabel('')
              }}>
                <option value="">{t.voiceDefaultDevice}</option>
                {microphone && !microphones.some(device => device.deviceId === microphone) &&
                  <option value={microphone}>{t.voiceMissingDevice}</option>}
                {microphones.map((device, index) => <option key={device.deviceId} value={device.deviceId}>
                  {device.label || `${t.voiceDevice} ${index + 1}`}
                </option>)}
              </select>
              {inputLabel && <p className="muted">{t.voiceUsedDevice} {inputLabel}</p>}
              {voiceStatus === 'voiceRecording' && <label className="microphone-meter">
                {t.voiceLevel} <meter min={0} max={100} value={inputLevel} />
              </label>}
            </div>}
            <div className="voice-label" aria-hidden="true">{voiceStatus ? t[voiceStatus] : t.mic}</div>
            <div className="sr-only" role="status">{voiceStatus ? t[voiceStatus] : ''}</div>
            <p id="voice-availability" className="muted">{voiceAvailable ? (recordingAvailable ? t.voiceRecordingPrivacy : t.voicePrivacy) : window.isSecureContext ? t.voiceUnavailable : t.voiceSecure}</p>
            <p role="status">{transcript && <>{t.heard} <span lang={language}>{transcript}</span></>}</p>
          </section>
        </div>

        <section className="panel task-panel" aria-labelledby="task-title">
          <h2 id="task-title">{t.options}</h2>
          <div className="features" role="group" aria-labelledby="task-title">
            {features.map(({ id, icon: Icon, ...item }) =>
              <button key={id} aria-pressed={mode === id} disabled={busy || listening} onClick={() => { setMode(id); setError(null) }}>
                <Icon aria-hidden="true" />{item[language]}
              </button>)}
          </div>
          <form noValidate onSubmit={event => { event.preventDefault(); if (!busy && !listening && !retryAt) void run({ mode, question }, !image && camera === 'on' ? 'camera' : 'selected') }}>
            {mode === 'ask' && <label className="question">{t.askLabel}
              <input value={question} onChange={event => setQuestion(event.target.value)} placeholder={t.askPlaceholder}
                maxLength={500} required disabled={busy || listening} />
            </label>}
            {mode === 'currency' && <p className="notice">{t.currency}</p>}
            <button type="submit" className="accent" aria-describedby="media-privacy" aria-disabled={busy || listening || !!retryAt}>
              {busy && <span className="spinner" aria-hidden="true" />}{busy ? t.analyzing : t.run}
            </button>
          </form>
        </section>
        <div role="status" aria-atomic="true">{status && <p className="muted">{t[status]}</p>}</div>
        {retryAt > 0 && <p className="notice">{t.cooldown}</p>}
        <div role="alert">{error && <p key={error.occurrence} className="error">{t[error.message]}</p>}</div>
        <section className="panel response" aria-labelledby="response-title">
          <h2 id="response-title"><Volume2 aria-hidden="true" />{t.response}</h2>
          <div role="status" aria-atomic="true" aria-busy={busy}>
            {!busy && currentAnswer && <div><p className="answer-text">{currentAnswer.text || t.noReadableText}</p>
              {currentAnswer.mode === 'currency' && <p className="notice">{t.currency}</p>}</div>}
          </div>
          {!busy && !currentAnswer && <p className="answer-placeholder">{answer ? t.responseLanguage : t.responseEmpty}</p>}
          <div className="controls">
            <button disabled={!currentAnswer || busy || listening} onClick={() => { if (currentAnswer) speak(currentAnswer, true) }}><Volume2 aria-hidden="true" />{t.repeat}</button>
            <button onClick={() => playback.stop()}><Square aria-hidden="true" />{t.stop}</button>
            <label className="speech-speed">
              {t.speechSpeed}
              <select value={speechRate} onChange={event => {
                const rate = Number(event.target.value)
                setSpeechRate(rate)
                playback.setRate(rate)
              }}>
                {[0.75, 1, 1.25, 1.5].map(rate => (
                  <option key={rate} value={rate}>{rate}×</option>
                ))}
              </select>
            </label>
            <label className="checkbox"><input type="checkbox" checked={autoRead}
              onChange={event => {
                audioEnabled.current = event.target.checked
                setAutoRead(event.target.checked)
                if (!event.target.checked) playback.stop()
              }} />{t.autoplay}</label>
          </div>
          <div role="status">{audioError && <p className="notice">{t[audioError]}</p>}</div>
        </section>
        <Contact language={language} />
      </main>
      <footer className="shell">{t.safety}</footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
