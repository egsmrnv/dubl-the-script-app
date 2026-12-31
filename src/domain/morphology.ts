// Layout and provenance: scripts/build-lexicon.mjs and public/lexicon/manifest.json.
type Rule = [pos: string, flags: number, cutLeft: number, cutRight: number, prefix: string, suffix: string]
type Tail = { alphabet: string; rules: Rule[]; sets: number[][] }
export type Reading = { lemma: string; pos: string; proper: boolean; plural: boolean; animate: boolean }
export class Lexicon {
  readonly words: number
  private root: number
  private data: Uint32Array
  private meta: Tail
  private symbols = new Uint8Array(65536)
  constructor(bytes: ArrayBuffer) {
    const header = new DataView(bytes)
    if (header.getUint32(0) !== 0x44424c31) throw Error('Неверный формат словаря')
    this.root = header.getUint32(4, true)
    this.words = header.getUint32(8, true)
    const end = header.getUint32(12, true)
    this.data = new Uint32Array(bytes, 16, (end - 16) / 4)
    this.meta = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, end)))
    const { alphabet } = this.meta
    for (let i = 0; i < alphabet.length; i++) this.symbols[alphabet.charCodeAt(i)] = i + 1
    if (this.root >= this.data.length || !this.meta.rules.length) throw Error('Неполный словарь')
  }
  private next(at: number, symbol: number) {
    if (!symbol) return -1
    const graph = this.data
    let low = at + 1,
      high = at + (graph[at] & 255)
    while (low <= high) {
      const m = (low + high) >>> 1,
        edge = graph[m],
        c = edge & 255
      if (c === symbol) return edge >>> 8
      if (c < symbol) low = m + 1
      else high = m - 1
    }
    return -1
  }
  // Follow only existing paths. For an input е keep possible ё readings as well.
  lookup(input: string): Reading[] {
    const word = input.toLowerCase().normalize('NFC')
    if (!word || word.length > 128) return []
    const result: Reading[] = []
    const visit = (start: number, node: number, spelling: string) => {
      for (let i = start; i < spelling.length; i++) {
        const code = spelling.charCodeAt(i)
        if (code === 1077) {
          const yo = this.next(node, this.symbols[1105])
          if (yo >= 0) visit(i + 1, yo, spelling.slice(0, i) + 'ё' + spelling.slice(i + 1))
        }
        node = this.next(node, this.symbols[code])
        if (node < 0) return
      }
      for (const id of this.meta.sets[this.data[node] >>> 8]) {
        const [pos, flags, left, right, head, tail] = this.meta.rules[id]
        const lemma = head + spelling.slice(left, spelling.length - right) + tail
        const proper = !!(flags & 1),
          plural = !!(flags & 2),
          animate = !!(flags & 4)
        if (
          !result.some(
            (r) =>
              r.lemma === lemma &&
              r.pos === pos &&
              r.proper === proper &&
              r.plural === plural &&
              r.animate === animate,
          )
        )
          result.push({ lemma, pos, proper, plural, animate })
      }
    }
    visit(0, this.root, word)
    return result
  }
}
