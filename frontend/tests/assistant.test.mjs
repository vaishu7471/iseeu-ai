import assert from 'node:assert/strict'
import test from 'node:test'
import { voiceCommand } from '../src/commands.ts'
import { analysisError, copy } from '../src/copy.ts'
import { createPlayback, locales, voiceFor } from '../src/speech.ts'
import { plainAnswer, retryDelay } from '../src/response.ts'

test('cleans common model formatting into the same text used for display and speech', () => {
  const answer = '# Objects\n\n1. **Chair** on the left\n- _Cup_ on the table\n> [Label](https://example.test) says `A12`.'
  assert.equal(plainAnswer(answer), 'Objects\nChair on the left\nCup on the table\nLabel says A12.')
  assert.equal(plainAnswer('**పుస్తకం**\n~~పాతది~~ కొత్తది'), 'పుస్తకం\nపాతది కొత్తది')
  assert.equal(plainAnswer('Order A_12_B costs ₹50.'), 'Order A_12_B costs ₹50.')
})

test('preserves numbered transcription and localized unreadable notices', () => {
  assert.equal(plainAnswer('```text\n1. ITEM A\nవచనం చదవలేకపోయాము\n```', true), '1. ITEM A\nవచనం చదవలేకపోయాము')
})

test('routes English and Telugu voice commands while preserving spoken questions', () => {
  assert.deepEqual(voiceCommand('Read the text.'), { action: 'feature', mode: 'text', question: '' })
  assert.deepEqual(voiceCommand('వస్తువులను గుర్తించండి।'), { action: 'feature', mode: 'objects', question: '' })
  assert.deepEqual(voiceCommand('Take  a photo!'), { action: 'capture' })
  assert.deepEqual(voiceCommand('ఫోటో తీసి విశ్లేషించండి'), { action: 'captureAndAnalyze' })
  assert.deepEqual(voiceCommand('Open camera'), { action: 'start' })
  assert.deepEqual(voiceCommand('కెమెరా ఆపండి'), { action: 'stop' })
  assert.deepEqual(voiceCommand('బల్లపై ఏముంది?'), { action: 'feature', mode: 'ask', question: 'బల్లపై ఏముంది?' })
})

test('handles retry seconds, HTTP dates, missing and invalid advice', () => {
  const now = Date.parse('2026-11-29T12:00:00Z')
  assert.equal(retryDelay('12', now), 12_000)
  assert.equal(retryDelay('Sun, 29 Nov 2026 12:00:45 GMT', now), 45_000)
  assert.equal(retryDelay('0', now), 1000)
  assert.equal(retryDelay(null, now), 30_000)
  assert.equal(retryDelay('invalid', now), 30_000)
  assert.equal(analysisError(429), 'providerQuota')
  assert.equal(analysisError(502, copy.en.providerQuota), 'providerQuota')
})

test('preserves printed symbols and spacing inside an OCR wrapper', () => {
  const printed = '# 24\n- A_B_12\n\nNike\nస్వాగతం'
  assert.equal(plainAnswer('~~~text\n' + printed + '\n~~~', true), printed)
  assert.equal(plainAnswer('Objects\n=======\n**Chair**'), 'Objects\nChair')
})

test('prefers te-IN and accepts only compatible Telugu voices', () => {
  const english = { lang: 'en-GB' }
  const otherTelugu = { lang: 'te' }
  const telugu = { lang: 'te_IN' }
  assert.equal(locales.te, 'te-IN')
  assert.equal(voiceFor('te', [english, otherTelugu, telugu]), telugu)
  assert.equal(voiceFor('te', [english, otherTelugu]), otherTelugu)
  assert.equal(voiceFor('te', [english, { lang: 'hi-IN' }]), undefined)
  assert.equal(voiceFor('en', [telugu, english]), english)
})

const tick = () => new Promise(resolve => setImmediate(resolve))

test('queues native English and uses native Telugu if the server is unavailable', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  const lines = []
  const fakeSynthesis = {
    getVoices: () => [{ lang: 'en-GB' }, { lang: 'te-IN' }],
    speak: line => lines.push(line),
    cancel: t.mock.fn(),
  }
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text }
  }
  t.after(() => { delete globalThis.SpeechSynthesisUtterance })
  const player = createPlayback(error => assert.equal(error, null), fakeSynthesis)
  player.say('Hello', 'en')
  player.say('నమస్కారం', 'te')
  assert.equal(lines.length, 1)
  assert.equal(lines[0].voice.lang, 'en-GB')
  assert.equal(lines[0].rate, 1)
  assert.equal(globalThis.fetch.mock.callCount(), 0)
  player.setRate(0.75)
  lines[0].onend()
  await tick()
  assert.equal(lines[1].lang, 'te-IN')
  assert.equal(lines[1].rate, 0.75)
  player.stop()
  assert.equal(fakeSynthesis.cancel.mock.callCount(), 1)
})

test('Telugu uses server MP3 even with a native voice, then replays at the selected speed', async t => {
  const audios = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/tts')
    assert.deepEqual(JSON.parse(options.body), { text: 'నమస్కారం' })
    return new Response(new Blob(['mp3'], { type: 'audio/mpeg' }))
  })
  globalThis.Audio = class {
    constructor() { audios.push(this) }
    play() {
      return audios.length === 1
        ? Promise.reject(new DOMException('Requires interaction', 'NotAllowedError'))
        : Promise.resolve()
    }
    pause() { this.paused = true }
    removeAttribute() {}
  }
  t.after(() => { delete globalThis.Audio })
  let reportError
  const failure = new Promise(resolve => { reportError = resolve })
  const player = createPlayback(error => { if (error) reportError(error) }, {
    getVoices: () => [{ lang: 'te-IN' }],
    speak: () => assert.fail('Online Telugu audio should be preferred'),
  })
  player.say('నమస్కారం', 'te')
  assert.equal(await failure, 'audioBlocked')
  assert.equal(audios[0].paused, true)
  assert.equal(audios[0].playbackRate, 1)
  player.setRate(1.25)
  player.replay('నమస్కారం', 'te')
  assert.equal(audios.length, 2)
  assert.equal(audios[1].playbackRate, 1.25)
  player.setRate(1.5)
  assert.equal(audios[1].playbackRate, 1.5)
  assert.equal(globalThis.fetch.mock.callCount(), 1)
  player.stop()
  assert.equal(audios[1].paused, true)
})

test('stop aborts pending fallback and discards queued speech before a language change', async t => {
  let request
  t.mock.method(globalThis, 'fetch', (_url, options) => {
    request = options
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason)))
  })
  const errors = []
  const player = createPlayback(error => errors.push(error))
  player.say('మొదటిది', 'te')
  player.replay('మొదటిది', 'te')
  assert.equal(globalThis.fetch.mock.callCount(), 1)
  player.say('రెండవది', 'te')
  player.stop()
  player.say('Hello', 'en')
  await tick()
  assert.equal(request.signal.aborted, true)
  assert.equal(globalThis.fetch.mock.callCount(), 1)
  assert.equal(errors.at(-1), 'noVoice')
})

test('Telugu reports playback failure when the server and native synthesis fail', async t => {
  globalThis.SpeechSynthesisUtterance = class {}
  t.after(() => { delete globalThis.SpeechSynthesisUtterance })
  const synthesis = {
    getVoices: () => [{ lang: 'te-IN' }],
    speak: utterance => utterance.onerror({ error: 'voice-unavailable' }),
    cancel() {},
  }
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  let reportError
  const failure = new Promise(resolve => { reportError = resolve })
  const player = createPlayback(error => { if (error) reportError(error) }, synthesis)
  player.say('నమస్కారం', 'te')
  assert.equal(await failure, 'speechError')
  assert.equal(globalThis.fetch.mock.callCount(), 1)
})
