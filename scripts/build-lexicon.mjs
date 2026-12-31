// Offline conversion of the data files from pymorphy3-dicts-ru. No package code is executed.
// Usage: node scripts/build-lexicon.mjs [local .whl]
import { unzipSync } from 'fflate'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
const source =
  'https://files.pythonhosted.org/packages/b0/67/469e9e52d046863f5959928794d3067d455a77f580bf4a662630a43eb426/pymorphy3_dicts_ru-2.4.417150.4580142-py2.py3-none-any.whl'
const checksum = '718bac64c73c10c16073a199402657283d9b64c04188b694f6d3e9b0d85440f4'
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const wheel = process.argv[2]
  ? readFileSync(process.argv[2])
  : Buffer.from(await (await fetch(source)).arrayBuffer())
assert.equal(digest(wheel), checksum, 'Unexpected dictionary package')
const zip = unzipSync(wheel, {
  filter: (f) =>
    /\/(meta\.json|gramtab-opencorpora-int\.json|suffixes\.json|paradigms\.array|words\.dawg)$/.test(f.name),
})
const file = (name) => Buffer.from(zip['pymorphy3_dicts_ru/data/' + name])
const json = (name) => JSON.parse(file(name).toString())
const meta = Object.fromEntries(json('meta.json')),
  suffixes = json('suffixes.json'),
  tags = json('gramtab-opencorpora-int.json')
const prefixes = meta.compile_options.paradigm_prefixes
const array = file('paradigms.array')
let cursor = 0
const take = () => {
  const n = array.readUInt16LE(cursor)
  cursor += 2
  return n
}
const paradigms = Array.from({ length: take() }, () => Array.from({ length: take() }, take))
assert.equal(cursor, array.length)

// In the source double-array automaton a byte transition uses the XOR of
// state, offset and input byte. Each word ends in 0x01 and base64 payloads.
const data = file('words.dawg'),
  n = data.readUInt32LE(0),
  guide = 8 + 4 * n
const unit = (i) => data.readUInt32LE(4 + i * 4)
function children(i, visit) {
  const u = unit(i),
    base = i ^ ((u >>> 10) << ((u & 512) >>> 6))
  for (let b = data[guide + 2 * i]; b;) {
    const j = base ^ b
    assert.equal(unit(j) & 255, b)
    visit(b, j)
    b = data[guide + 2 * j + 1]
  }
}
function forms(i, word, visit) {
  if (unit(i) & 256) {
    const b = Buffer.from(word, 'base64')
    assert.equal(b.length, 4)
    visit(b.readUInt16BE(0), b.readUInt16BE(2))
  }
  children(i, (byte, j) => forms(j, word + String.fromCharCode(byte), visit))
}
// The lemma is the input stem plus the affixes at index 0 of its paradigm.
const rules = [],
  ruleIds = new Map()
function rule(id, k) {
  const p = paradigms[id],
    len = p.length / 3
  assert.ok(k < len)
  const tag = tags[p[len + k]]
  const pos = tag.split(/[ ,]/)[0]
  const flags =
    (/\b(Name|Surn|Patr|Geox|Orgn|Trad)\b/.test(tag) ? 1 : 0) |
    (/\bplur\b/.test(tag) ? 2 : 0) |
    (/\banim\b/.test(tag) ? 4 : 0)
  const r = [
    pos,
    flags,
    prefixes[p[2 * len + k]].length,
    suffixes[p[k]].length,
    prefixes[p[2 * len]],
    suffixes[p[0]],
  ]
  const key = JSON.stringify(r)
  if (!ruleIds.has(key)) ruleIds.set(key, rules.push(r) - 1)
  return ruleIds.get(key)
}
const endings = new Map(),
  sets = [[]],
  setIds = new Map()
function terminal(i) {
  if (endings.has(i)) return endings.get(i)
  let total = 0
  const ids = new Set()
  forms(i, '', (id, k) => {
    ids.add(rule(id, k))
    total++
  })
  const list = [...ids].sort((a, b) => a - b),
    k = list.join(',')
  if (!setIds.has(k)) setIds.set(k, sets.push(list) - 1)
  const value = { set: setIds.get(k), total }
  endings.set(i, value)
  return value
}
// Coalesce UTF-8 into single alphabet transitions, and merge identical suffix states.
// Each node has one header [rule set:24 | child count:8], followed by sorted
// edges [target word offset:24 | alphabet symbol:8]. Offsets are in 32-bit units.
const alphabet = new Map(),
  nodes = new Map(),
  unique = new Map(),
  graph = []
function visit(i) {
  const cached = nodes.get(i)
  if (cached) return cached
  let set = 0,
    words = 0,
    total = 0
  const edges = []
  function follow(char, j) {
    if (!alphabet.has(char)) alphabet.set(char, alphabet.size + 1)
    const child = visit(j)
    edges.push(child.at * 256 + alphabet.get(char))
    words += child.words
    total += child.total
  }
  children(i, (b, j) => {
    if (b === 1) {
      const t = terminal(j)
      set = t.set
      total += t.total
      words++
    } else if (b < 128) follow(String.fromCharCode(b), j)
    else if (b >> 4 === 14) {
      children(j, (b2, k) =>
        children(k, (b3, l) =>
          follow(String.fromCharCode(((b & 15) << 12) | ((b2 & 63) << 6) | (b3 & 63)), l),
        ),
      )
    } else {
      assert.equal(b >> 5, 6)
      children(j, (b2, k) => follow(String.fromCharCode(((b & 31) << 6) | (b2 & 63)), k))
    }
  })
  edges.sort((a, b) => (a & 255) - (b & 255))
  const header = set * 256 + edges.length
  const signature = header + ':' + edges.join('.')
  let at = unique.get(signature)
  if (at === undefined) {
    at = graph.length
    unique.set(signature, at)
    graph.push(header, ...edges)
  }
  const node = { at, words, total }
  nodes.set(i, node)
  return node
}
const root = visit(0)
assert.equal(root.total, meta.words_dawg_length)
assert.ok(alphabet.size < 256 && graph.length < 2 ** 24 && sets.length < 2 ** 24)
const tail = Buffer.from(JSON.stringify({ alphabet: [...alphabet.keys()].join(''), rules, sets }))
const bytes = Buffer.alloc(16 + graph.length * 4)
bytes.write('DBL1')
bytes.writeUInt32LE(root.at, 4)
bytes.writeUInt32LE(root.words, 8)
bytes.writeUInt32LE(bytes.length, 12)
graph.forEach((v, i) => bytes.writeUInt32LE(v, 16 + 4 * i))
const bin = Buffer.concat([bytes, tail])
const manifest = {
  source,
  sourceSha256: checksum,
  attribution: 'OpenCorpora, via pymorphy3-dicts-ru 2.4.417150.4580142',
  license: 'https://creativecommons.org/licenses/by-sa/3.0/',
  changes: 'Packed word graph, lemma transformations, part of speech and reduced grammatical flags.',
  sourceRevision: meta.source_revision,
  sourceLexemes: meta.source_lexemes_count,
  sourceAnalyses: root.total,
  spellings: root.words,
  states: unique.size,
  rules: rules.length,
  ruleSets: sets.length,
  bytes: bin.length,
  sha256: digest(bin),
}
const out = new URL('../public/lexicon/', import.meta.url)
writeFileSync(new URL('ru.bin', out), bin)
writeFileSync(new URL('manifest.json', out), JSON.stringify(manifest, null, 2) + '\n')
console.log(manifest)
