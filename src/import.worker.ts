import { parse } from './domain/parser'
import { prepare } from './domain/resources'
self.onmessage = ({ data }: { data: string }) => {
  try {
    const project = parse(data, 'Черновик')
    self.postMessage({ project, facts: prepare(project) })
  } catch {
    self.postMessage({ error: true })
  }
}
