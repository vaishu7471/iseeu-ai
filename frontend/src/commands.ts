import { features, type Mode } from './copy.ts'

const cameraCommands = {
  start: ['start camera', 'open camera', 'కెమెరా ఆన్', 'కెమెరా ప్రారంభించండి'],
  stop: ['stop camera', 'close camera', 'కెమెరా ఆఫ్', 'కెమెరా ఆపండి'],
  capture: ['capture photo', 'take a photo', 'take a picture', 'ఫోటో తీయండి', 'ఫోటో తీయి'],
  analyze: ['analyze photo', 'ఫోటోను విశ్లేషించండి'],
  captureAndAnalyze: ['capture and analyze', 'ఫోటో తీసి విశ్లేషించండి'],
} as const

type Command = { action: keyof typeof cameraCommands } | { action: 'feature'; mode: Mode; question: string }

export function voiceCommand(command: string): Command {
  const normalized = command.trim().toLowerCase().replace(/[.!?।,]+$/u, '').trim().replace(/\s+/g, ' ')
  for (const [action, phrases] of Object.entries(cameraCommands)) {
    if (phrases.some(phrase => phrase === normalized)) return { action: action as keyof typeof cameraCommands }
  }
  const feature = features.find(item => item.commands.some(phrase => phrase === normalized))
  return { action: 'feature', mode: feature?.id ?? 'ask', question: feature ? '' : command.trim() }
}
