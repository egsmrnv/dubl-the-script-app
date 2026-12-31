import { installLexicon } from './lexicon'
import { parse } from './domain/parser'
import { prepare } from './domain/resources'
self.onmessage = ({ data }: { data: { source: string; bytes: ArrayBuffer } }) => {
  try {
    installLexicon(data.bytes)
    const project = parse(data.source, 'Черновик')
    self.postMessage({ project, facts: prepare(project) })
  } catch {
    self.postMessage({ error: true })
  }
}
