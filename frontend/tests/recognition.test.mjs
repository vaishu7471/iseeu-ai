import assert from 'node:assert/strict'
import test from 'node:test'
import { recognize } from '../src/recognition.ts'
import { voiceCommand } from '../src/commands.ts'

for (const [language, locale, words, expected] of [
  ['en', 'en-IN', 'What is on the table?', { action: 'feature', mode: 'ask', question: 'What is on the table?' }],
  ['te', 'te-IN', 'బల్లపై ఏముంది?', { action: 'feature', mode: 'ask', question: 'బల్లపై ఏముంది?' }],
  ['en', 'en-IN', ' Take a photo. ', { action: 'capture' }],
  ['te', 'te-IN', ' అక్షరాలను చదువు. ', { action: 'feature', mode: 'text', question: '' }],
]) {
  test(`recognizes and routes ${locale} utterance "${words}"`, async () => {
    class FakeRecognition {
      start() {
        assert.equal(this.lang, locale)
        assert.equal(this.continuous, false)
        this.onstart()
        this.onspeechend()
        this.onresult({ results: [{ isFinal: true, 0: { transcript: words } }] })
        this.onend()
      }
    }
    const statuses = []
    const result = await recognize(language, new AbortController().signal, status => statuses.push(status), FakeRecognition)
    assert.deepEqual(result, { transcript: words.trim() })
    assert.deepEqual(voiceCommand(result.transcript), expected)
    assert.deepEqual(statuses, ['voiceStarting', 'voiceListening', 'voiceProcessing'])
  })
}

for (const [reason, error] of [
  ['not-allowed', 'voicePermission'], ['audio-capture', 'voiceInput'],
  ['network', 'voiceNetwork'], ['language-not-supported', 'voiceLanguage'],
  ['no-speech', 'voiceSilence'], ['service-not-allowed', 'voiceService'],
]) {
  test(`cleans up on ${reason} without waiting for an end event`, async () => {
    let aborted = false
    class FakeRecognition {
      start() { this.onerror({ error: reason }) }
      abort() {
        aborted = true
        assert.equal(this.onresult, null)
      }
    }
    assert.deepEqual(await recognize('en', new AbortController().signal, () => {}, FakeRecognition), { error })
    assert.equal(aborted, true)
  })
}

test('retries with the installed matching local language pack', async () => {
  class FakeRecognition {
    static async available(options) {
      assert.deepEqual(options, { langs: ['te-IN'], processLocally: true })
      return 'available'
    }
    start() {
      if (!this.processLocally) this.onerror({ error: 'network' })
      else {
        this.onresult({ results: [{ isFinal: true, 0: { transcript: 'ఇది ఏమిటి?' } }] })
        this.onend()
      }
    }
    abort() {}
  }
  const statuses = []
  assert.deepEqual(await recognize('te', new AbortController().signal, status => statuses.push(status), FakeRecognition),
    { transcript: 'ఇది ఏమిటి?' })
  assert.deepEqual(statuses, ['voiceStarting', 'voiceRetry'])
})

test('times out or cancels an active session and ignores late results', async () => {
  let current
  class FakeRecognition {
    start() { current = this }
    abort() { this.aborted = true }
  }
  const signal = new AbortController()
  assert.deepEqual(await recognize('en', signal.signal, () => {}, FakeRecognition, 5), { error: 'voiceTimeout' })
  assert.equal(current.aborted, true)
  const pending = recognize('en', signal.signal, () => {}, FakeRecognition)
  const late = current.onresult
  signal.abort()
  late({ results: [{ isFinal: true, 0: { transcript: 'Late result' } }] })
  assert.equal(await pending, null)
  assert.equal(current.aborted, true)
})

test('keeps the original error when abort synchronously delivers a late end event', async () => {
  class FakeRecognition {
    start() {
      this.lateEnd = this.onend
      this.onerror({ error: 'not-allowed' })
    }
    abort() {
      this.lateEnd()
      throw new Error('Already ended')
    }
  }
  assert.deepEqual(await recognize('en', new AbortController().signal, () => {}, FakeRecognition),
    { error: 'voicePermission' })
})
