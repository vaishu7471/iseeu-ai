import assert from 'node:assert/strict'
import test from 'node:test'
import { recordSpeech } from '../src/recording.ts'

function mockRecorder(t) {
  const track = { stop: t.mock.fn(), label: 'USB audio' }
  const mediaDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices')
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: t.mock.fn(async () => ({ getTracks: () => [track], getAudioTracks: () => [track] })) },
  })
  globalThis.MediaRecorder = class {
    static isTypeSupported = type => type.startsWith('audio/webm')
    mimeType = 'audio/webm;codecs=opus'
    state = 'inactive'
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => {
        this.ondataavailable({ data: new Blob(['audio']) })
        this.onstop()
      })
    }
  }
  t.after(() => {
    if (mediaDescriptor) Object.defineProperty(navigator, 'mediaDevices', mediaDescriptor)
    else delete navigator.mediaDevices
    delete globalThis.MediaRecorder
  })
  return track
}

test('finishes recording and releases the microphone before sending Telugu audio', async t => {
  const track = mockRecorder(t)
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(track.stop.mock.callCount(), 1)
    assert.equal(url, '/api/transcribe')
    assert.equal(options.body.get('language'), 'te')
    assert.equal(options.body.get('audio').type, 'audio/webm')
    assert.equal(await options.body.get('audio').text(), 'audio')
    return Response.json({ transcript: 'ఇది ఏమిటి?' })
  })
  const states = []
  const result = await recordSpeech('te', new AbortController().signal, state => states.push(state),
    finish => finish?.())
  assert.deepEqual(states, ['voiceStarting', 'voiceRecording', 'voiceProcessing'])
  assert.deepEqual(result, { transcript: 'ఇది ఏమిటి?' })
})


test('uses the selected device, meters silent input and skips upload', async t => {
  const track = mockRecorder(t)
  const close = t.mock.fn(async () => {})
  globalThis.AudioContext = class {
    state = 'running'
    createMediaStreamSource() { return { connect() {}, disconnect() {} } }
    createAnalyser() { return { fftSize: 8, getFloatTimeDomainData: samples => samples.fill(0) } }
    async resume() {}
    close = close
  }
  t.after(() => { delete globalThis.AudioContext })
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw Error('Unexpected upload') })
  const levels = []
  let finish
  let label
  const result = await recordSpeech('en', new AbortController().signal, () => {}, stop => { finish = stop }, {
    deviceId: 'usb-id',
    onDevice: value => { label = value },
    onLevel: level => {
      levels.push(level)
      if (levels.length === 4) finish()
    },
  })
  assert.deepEqual(navigator.mediaDevices.getUserMedia.mock.calls[0].arguments[0].audio.deviceId, { exact: 'usb-id' })
  assert.equal(label, 'USB audio')
  assert.deepEqual(levels, [0, 0, 0, 0])
  assert.deepEqual(result, { error: 'voiceNoSignal' })
  assert.equal(track.stop.mock.callCount(), 1)
  assert.equal(close.mock.callCount(), 1)
  assert.equal(fetch.mock.callCount(), 0)
})
