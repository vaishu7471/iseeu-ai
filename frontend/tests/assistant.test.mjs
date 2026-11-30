import assert from 'node:assert/strict'
import test from 'node:test'
import { voiceCommand } from '../src/commands.ts'
import { analysisError, copy } from '../src/copy.ts'
import { locales, voiceFor } from '../src/speech.ts'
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

test('selects te-IN for Telugu and rejects unrelated or differently tagged voices', () => {
  const english = { lang: 'en-GB' }
  const otherTelugu = { lang: 'te' }
  const telugu = { lang: 'te_IN' }
  assert.equal(locales.te, 'te-IN')
  assert.equal(voiceFor('te', [english, otherTelugu, telugu]), telugu)
  assert.equal(voiceFor('te', [english, otherTelugu, { lang: 'hi-IN' }]), undefined)
  assert.equal(voiceFor('en', [telugu, english]), english)
})
