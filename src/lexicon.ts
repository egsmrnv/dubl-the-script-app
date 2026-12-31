import { Lexicon } from './domain/morphology.ts'

// The application loads one data file. A worker receives a clone of the same
// bytes, so imports need no separate request or server-side text processing.
export let russian: Lexicon
export let lexiconBytes: ArrayBuffer
export function installLexicon(bytes: ArrayBuffer) {
  russian = new Lexicon(bytes)
  lexiconBytes = bytes
}
export async function loadLexicon() {
  const response = await fetch(import.meta.env.BASE_URL + 'lexicon/ru.bin?v=417150-1')
  if (!response.ok) throw Error('Словарь недоступен')
  installLexicon(await response.arrayBuffer())
}
// The Node test runner and benchmark execute the same synchronous scanner.
if (!import.meta.env) {
  const file = '../public/lexicon/ru.bin'
  const bytes = process.getBuiltinModule('node:fs')!.readFileSync(new URL(file, import.meta.url))
  installLexicon(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
}
