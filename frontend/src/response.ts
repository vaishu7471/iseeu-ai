// Strip common presentation markup while retaining line breaks and literal punctuation.
export function plainAnswer(answer: string, transcription = false): string {
  if (transcription) {
    const fenced = /^ {0,3}(`{3,}|~{3,})[^\r\n]*\r?\n([\s\S]*?)\r?\n {0,3}\1[ \t]*$/u.exec(answer.trim())
    if (fenced) return fenced[2].trim()
  }
  const marker = transcription ? /^[ \t]*[-+*][ \t]+/gm : /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?/gm
  const source = transcription ? answer : answer.replace(/^[ \t]*={2,}[ \t]*$/gm, '')
  const text = source
    .replace(/^ {0,3}(?:`{3,}|~{3,})[^\r\n]*$/gm, '')
    .replace(/^ {0,3}(?:[-*_][ \t]*){3,}$/gm, '')
    .replace(/^([ \t]*)(?:>[ \t]*)+/gm, '$1')
    .replace(/^[ \t]*#{1,6}[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/gm, '$1')
    .replace(marker, '')
    .replace(/!?\[([^\]\n]*)\]\((?:[^()\n]|\([^()\n]*\))*\)/g, '$1')
    .replace(/(`+)([^\n]*?)\1/g, '$2')
    .replace(/(\*{1,3}|_{1,3}|~~)(?=\S)([^\n]*?\S)\1/g, (match, marker, content, offset, text) => {
      if (marker.startsWith('_') && /[\p{L}\p{N}]/u.test(text[offset - 1] ?? '')) return match
      return content
    })
    .replace(/\\([\\`*_{}[\]()#+.!>~-])/g, '$1')
    .trim()
  return transcription ? text : text.replace(/^[ \t]*\r?\n/gm, '')
}

export function retryDelay(header: string | null, now = Date.now()): number {
  const value = header?.trim()
  if (!value) return 30_000
  const delay = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - now
  // Keep the delay within the browser's timer range.
  return Number.isFinite(delay) ? Math.min(Math.max(delay, 1000), 2_147_483_647) : 30_000
}
