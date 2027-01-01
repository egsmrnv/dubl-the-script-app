import { heading, workingHeading, plain, type Project } from './model.ts'
import { speaker, suffixOf } from './parser.ts'
import { remark, unwrap } from './typography.ts'
import { canonical } from './resources.ts'

// Millimetres, relative to the text area. See docs/formatting.md.
export const page = {
  width: 210,
  height: 297,
  top: 25,
  bottom: 12.5,
  left: 37.5,
  right: 25,
  header: 12.5,
  font: 'Courier New',
  pt: 12,
  linePt: 13.6,
}
export const indents = {
  heading: [0, 0],
  action: [0, 0],
  cue: [67.5, 0],
  dialogue: [37.5, 37.5],
  aside: [55, 45],
  caption: [0, 0],
  title: [32.5, 32.5],
  author: [32.5, 32.5],
  basis: [32.5, 32.5],
  contacts: [82.5, 0],
} as const
export type Style = keyof typeof indents
export type Paragraph = { kind: Style; text: string; gap: number }
export const width = page.width - page.left - page.right
export const lineMM = (page.linePt * 25.4) / 72
export const capacity = Math.floor((page.height - page.top - page.bottom) / lineMM)
const columns = (k: Style) =>
  Math.floor((width - indents[k][0] - indents[k][1]) / ((page.pt * 0.6 * 25.4) / 72))

const clean = (s: string) =>
  s
    .replace(/\u00ad/g, '')
    .trim()
    .replace(/\s+/g, ' ')
export function paragraphs(p: Project, working = false) {
  const body: Paragraph[] = []
  function add(kind: Style, text: string) {
    const previous = body.at(-1)?.kind
    const inSpeech =
      previous && ['cue', 'aside', 'dialogue'].includes(previous) && ['aside', 'dialogue'].includes(kind)
    body.push({ kind, text, gap: previous && !inSpeech ? 1 : 0 })
  }
  for (const scene of p.scenes) {
    const slug = working ? workingHeading(scene, 'ru', true) : heading(scene)
    if (slug) add('heading', clean(slug))
    for (const b of scene.blocks) {
      const text = clean(plain(b))
      if (!text) continue
      switch (b.attrs.kind) {
        case 'cue': {
          const name = canonical(speaker(text), p.decisions)
          add('cue', name.toUpperCase())
          const extra = suffixOf(text).trim()
          if (extra) add('aside', remark(extra))
          break
        }
        case 'aside':
          add('aside', remark(text))
          break
        case 'dialogue':
          add('dialogue', unwrap(text))
          break
        case 'caption':
          add('caption', 'ТИТР: ' + text.replace(/^ТИТРЫ?\s*:\s*/iu, ''))
          break
        default:
          add('action', text)
      }
    }
  }
  return body
}

export function wrap(text: string, kind: Style) {
  const max = columns(kind)
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line)
      line = ''
    }
    line += line ? ' ' + word : word
  }
  lines.push(line)
  return lines
}
export function coverParagraphs(p: Project) {
  const result: Paragraph[] = []
  let used = 0
  function add(kind: Style, text: string, gap: number) {
    result.push({ kind, text, gap })
    used += gap + wrap(text, kind).length
  }
  add('title', clean(p.title).toUpperCase(), 13)
  add('author', clean(p.cover.author), 1)
  add('basis', clean(p.cover.basis), 1)
  for (const [i, line] of p.cover.contacts.split(/\r?\n/).entries())
    add('contacts', clean(line), i === 0 ? Math.max(1, 38 - used) : 0)
  return result
}

export const keepsNext = (kind: Style) => ['heading', 'cue', 'aside'].includes(kind)
const speechFollows = (kind?: Style) => kind === 'aside' || kind === 'dialogue'
export function groupBlocks(blocks: Paragraph[]) {
  const groups: Paragraph[][] = []
  let current: Paragraph[] = []
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    current.push(block)
    const glued = keepsNext(block.kind) || (block.kind === 'dialogue' && speechFollows(blocks[i + 1]?.kind))
    if (!glued) {
      groups.push(current)
      current = []
    }
  }
  if (current.length) groups.push(current)
  return groups
}

export type PageRow = { kind: Style; text: string; gap: number; part?: number }
export function rows(blocks: Paragraph[]): PageRow[] {
  return blocks.flatMap(({ kind, text, gap }, part) =>
    wrap(text, kind).map((line, i) => ({ kind, text: line, gap: i ? 0 : gap, part })),
  )
}
function continueSpeech(list: PageRow[], cut: number, end: number, actor: string) {
  const last = list[cut - 1]
  const part = last.part ?? 0
  const leftover = [
    last.text.slice(end).trim(),
    ...list.slice(cut).filter((row) => row.part === part).map((row) => row.text),
  ]
    .filter(Boolean)
    .join(' ')
  const rest: Paragraph[] = [{ kind: 'cue', text: actor.replace(/ \(ПРОД\.\)$/u, '') + ' (ПРОД.)', gap: 0 }]
  if (leftover) rest.push({ kind: last.kind, text: leftover, gap: 0 })
  let current: Paragraph | undefined
  let currentPart: number | undefined
  for (const row of list) {
    const next = row.part ?? 0
    if (next <= part) continue
    if (current && currentPart === next) current.text += ' ' + row.text
    else {
      current = { kind: row.kind, text: row.text, gap: 0 }
      currentPart = next
      rest.push(current)
    }
  }
  return rows(rest)
}
const size = (list: PageRow[]) => list.reduce((n, r) => n + r.gap + 1, 0)

// Move whole paragraphs or speech groups whenever possible. If there is ample
// space, only divide speech at a sentence boundary with at least two lines.
export function paginate(blocks: Paragraph[]) {
  const pages: PageRow[][] = [[]]
  let sheet = pages[0],
    used = 0
  let actor = ''
  const next = () => {
    if (used) {
      sheet = []
      pages.push(sheet)
      used = 0
    }
  }
  function emit(r: PageRow) {
    const gap = used ? r.gap : 0
    sheet.push({ ...r, gap })
    used += gap + 1
  }
  for (const group of groupBlocks(blocks)) {
    let list = rows(group)
    if (!list.length) continue
    const cue = group.find((b) => b.kind === 'cue')
    if (cue) actor = cue.text
    else if (group.at(-1)?.kind !== 'dialogue') actor = ''
    const speech = group.at(-1)?.kind === 'dialogue' && actor
    while (list.length) {
      if (!used) list[0] = { ...list[0], gap: 0 }
      const available = capacity - used
      if (size(list) <= available) {
        list.forEach(emit)
        break
      }
      const nearEdge = page.height - page.top - used * lineMM <= 37.5
      if (used && nearEdge) {
        next()
        continue
      }
      if (speech) {
        let n = 0,
          spoken = 0,
          cut = 0,
          end = 0
        for (let i = 0; i < list.length - 1; i++) {
          const line = list[i]
          n += line.gap + 1
          if (n + 1 > available) break
          if (line.kind !== 'dialogue' || ++spoken < 2) continue
          // A wrapped line can contain the beginning of the following sentence.
          for (const m of line.text.matchAll(/[.?!…][»"”)]*(?= |$)/gu)) {
            cut = i + 1
            end = m.index + m[0].length
          }
        }
        if (cut) {
          const last = list[cut - 1]
          list.slice(0, cut - 1).forEach(emit)
          emit({ ...last, text: last.text.slice(0, end) })
          emit({ kind: 'aside', text: '(ДАЛЬШЕ)', gap: 0 })
          next()
          list = continueSpeech(list, cut, end, actor)
          continue
        }
      }
      if (used) {
        next()
        continue
      }
      // A single block longer than an entire page cannot stay intact.
      // Preserve every line; this is a draft that needs editorial attention.
      let n = 0,
        i = 0
      for (const r of list) {
        n += 1 + r.gap
        if (n > capacity) break
        i++
      }
      list.splice(0, Math.max(i, 1)).forEach(emit)
      next()
      if (speech && list.length && list[0].kind !== 'cue')
        list = [{ kind: 'cue', text: actor.replace(/ \(ПРОД\.\)$/u, '') + ' (ПРОД.)', gap: 0 }, ...list]
    }
  }
  return pages
}
export function layoutWarnings(p: Project, working = false) {
  const warnings: string[] = []
  if (!p.cover.author.trim() || !p.cover.basis.trim() || !p.cover.contacts.trim())
    warnings.push('На титульном листе не заполнены автор, источник или контакты.')
  const title = rows(coverParagraphs(p))
  if (size(title) > capacity || size(title.filter((r) => r.kind !== 'contacts')) >= 38)
    warnings.push('Сократите сведения на титульном листе. Они не помещаются в отведённые строки.')
  const blocks = paragraphs(p, working)
  if (
    [...coverParagraphs(p), ...blocks].some((b) =>
      wrap(b.text, b.kind).some((l) => l.length > columns(b.kind)),
    )
  )
    warnings.push('Есть слова длиннее ширины абзаца. Проверьте вёрстку перед передачей.')
  if (groupBlocks(blocks).some((g) => size(rows(g)) - g[0].gap > capacity))
    warnings.push('Блок длиннее страницы. Разделите его по смыслу перед выдачей.')
  const sheets = paginate(blocks)
  const gaps = sheets
    .slice(0, -1)
    .flatMap((list, i) => (page.height - page.top - size(list) * lineMM > 37.5 ? [i + 1] : []))
  if (gaps.length)
    warnings.push(
      'Большой пробел внизу страницы (' + gaps.join(', ') + '). Проверьте деление абзацев по смыслу.',
    )
  return warnings
}
