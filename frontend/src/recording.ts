import type { Language } from './copy'
import type { RecognitionError, RecognitionStatus } from './recognition'

const formats = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']

export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia


function monitorInput(stream: MediaStream, onLevel: (level: number) => void) {
  if (typeof AudioContext === 'undefined') return null
  let context: AudioContext | undefined
  try {
    const audio = new AudioContext()
    context = audio
    const source = audio.createMediaStreamSource(stream)
    const analyser = audio.createAnalyser()
    source.connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let readings = 0
    let audible = 0
    void audio.resume().catch(() => {})
    const timer = setInterval(() => {
      if (audio.state !== 'running') return
      analyser.getFloatTimeDomainData(samples)
      const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length)
      const decibels = 20 * Math.log10(rms)
      readings += 1
      if (decibels >= -55) audible += 1
      onLevel(Math.round(Math.max(0, Math.min(100, (decibels + 60) / 60 * 100))))
    }, 50)
    return {
      stop() {
        clearInterval(timer)
        source.disconnect()
        void audio.close().catch(() => {})
        return readings >= 4 && audible < 2
      },
    }
  } catch {
    if (context) void context.close().catch(() => {})
    return null
  }
}

type RecordingInput = {
  deviceId?: string
  onDevice: (label: string) => void
  onLevel: (level: number) => void
}

export async function recordSpeech(
  language: Language,
  signal: AbortSignal,
  onStatus: (status: RecognitionStatus) => void,
  setFinish: (finish: (() => void) | null) => void,
  input?: RecordingInput,
): Promise<{ transcript: string } | { error: RecognitionError } | null> {
  onStatus('voiceStarting')
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true, noiseSuppression: true,
        ...(input?.deviceId ? { deviceId: { exact: input.deviceId } } : {}),
      },
      video: false,
    })
  } catch (error) {
    const permission = error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)
    const missing = error instanceof DOMException && ['NotFoundError', 'OverconstrainedError'].includes(error.name)
    return signal.aborted ? null : {
      error: permission ? 'voicePermission' : missing && input?.deviceId ? 'voiceDeviceUnavailable' : 'voiceInput',
    }
  }

  let audio: Blob | null
  let monitor: ReturnType<typeof monitorInput> = null
  let silent = false
  try {
    if (signal.aborted) return null
    if (input) {
      input.onDevice(stream.getAudioTracks()[0]?.label || '')
      monitor = monitorInput(stream, input.onLevel)
    }
    const mimeType = formats.find(type => MediaRecorder.isTypeSupported(type))
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    audio = await new Promise<Blob | null>((resolve, reject) => {
      const chunks: Blob[] = []
      const stop = () => { if (recorder.state !== 'inactive') recorder.stop() }
      const abort = () => {
        cleanup()
        stop()
        resolve(null)
      }
      const timer = setTimeout(stop, 10_000)
      function cleanup() {
        clearTimeout(timer)
        signal.removeEventListener('abort', abort)
        setFinish(null)
      }
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => {
        cleanup()
        resolve(new Blob(chunks, { type: recorder.mimeType.split(';')[0] }))
      }
      recorder.onerror = () => {
        cleanup()
        reject(new Error('Recording failed'))
      }
      try {
        recorder.start()
        signal.addEventListener('abort', abort, { once: true })
        setFinish(stop)
        onStatus('voiceRecording')
      } catch (error) {
        cleanup()
        reject(error)
      }
    })
  } catch {
    return { error: 'voiceInput' }
  } finally {
    stream.getTracks().forEach(track => track.stop())
    silent = monitor?.stop() ?? false
  }

  if (signal.aborted || !audio) return null
  if (silent) return { error: 'voiceNoSignal' }
  if (!audio.size) return { error: 'voiceSilence' }
  onStatus('voiceProcessing')
  const data = new FormData()
  data.set('audio', audio, 'recording')
  data.set('language', language)
  const deadline = AbortSignal.timeout(48_000)
  try {
    const response = await fetch('/api/transcribe', {
      method: 'POST', body: data, signal: AbortSignal.any([signal, deadline]),
    })
    if (!response.ok) return { error: 'voiceTranscriber' }
    const { transcript } = await response.json()
    if (typeof transcript !== 'string') return { error: 'voiceTranscriber' }
    return transcript.trim() ? { transcript: transcript.trim().slice(0, 500) } : { error: 'voiceSilence' }
  } catch {
    return signal.aborted ? null : { error: deadline.aborted ? 'voiceTimeout' : 'voiceNetwork' }
  }
}
