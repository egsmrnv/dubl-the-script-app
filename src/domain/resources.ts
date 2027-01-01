import {
  heading,
  para,
  itemKey,
  key,
  plain,
  formal,
  cats,
  type Item,
  type Category,
  type Project,
  type Scene,
  type Decision,
  type Block,
} from './model.ts'
import { speaker, suffixOf } from './parser.ts'

import { scan, declaredItems, simpleText } from './dictionary.ts'
import { remark, unwrap } from './typography.ts'
import { extractDay } from './days.ts'
import { concealed, entryId, findCatalog } from './catalog.ts'
export { scan } from './dictionary.ts'
export function canonical(name: string, ds: Decision[]) {
  return ds.length ? decisionIndex(ds).aliases.get(key(name)) || name : name
}
export function rendered(b: Block, p: Project) {
  const text = plain(b)
  if (b.attrs.kind !== 'cue') return text
  return (canonical(speaker(text), p.decisions) + suffixOf(text)).toUpperCase()
}
export type Found = Item & { evidence: string; manual: boolean; line?: number }
type Replacement = { sceneId: string; index: number; before: string; after: Block[]; format: boolean }
export type Issue = {
  scene: Scene
  title: string
  detail: string
  line?: number
  body?: boolean
  pair?: Decision
  normalize?: boolean
  fix?: Replacement
}
type Observation = Omit<Issue, 'scene'>
type Mention = {
  name: string
  id: string
  index: number
  start: number
  length: number
  kind: 'cue' | 'single' | 'pair' | 'caps'
  reverse?: string
}
type Facts = {
  items: Map<string, Found>
  mentions: Mention[]
  problems: Observation[]
  characters: Set<string>
  pairs: Set<string>
  wordCount: number
}
const cache = new WeakMap<Block[], Facts>()
const ignore =
  /^(?:НАТ|ИНТ|ЗТМ|КОНЕЦ|ТИТРЫ?|СТОП|СЦЕНА|ПАУЗА|КРУПНО|ЗКТ|ВСТАВКА|ВИДЕОВСТАВКА|ПЛАН|ТВ|США|СМС|НА|ИЗ|ОН|ОНА|МЫ|ВСЕ|EXT|INT|CUT TO|СД|ДЕНЬ|НОЧЬ|ВЕЧЕР|УТРО|ЗВУК|ТИШИНА|ЗАТЕМНЕНИЕ|КОНЕЦ ВОСПОМИНАНИЯ)$/
const reverse = (id: string) => id.split(' ').reverse().join(' ')
function keepLine(b: Block, line?: number) {
  if (line) b.attrs.line = line
  return b
}
function changeText(s: Scene, index: number, after: Block[], format: boolean): Replacement {
  const block = s.blocks[index]
  return {
    sceneId: s.id,
    index,
    before: plain(block),
    after: after.map((b) => keepLine(b, block.attrs.line)),
    format,
  }
}
// Compile both alphabets once. Restrict to Cyrillic/Latin only after the whole
// paragraph has passed simpleText, so a Unicode letter never becomes a boundary.
function namePatterns(upper: string, lower: string, flags: string, letters = upper + lower) {
  const letter = `[${letters}]`
  const alphanumeric = `[${letters}\\d]`
  const capital = `[${upper}]`
  const part = `${capital}[${lower}]+`
  const name = `${part}(?:-${part})?`
  return {
    caps: new RegExp(
      `(?<!${alphanumeric})${capital}{2,}(?:[ -]${capital}{2,}){0,3}(?!${alphanumeric})`,
      flags,
    ),
    pair: new RegExp(`(?<!${letter})(?=(${name}\\s+${name})(?!${letter}))`, flags),
    single: new RegExp(`(?<!${letter})${name}(?!${letter})`, flags),
  }
}
const simpleNames = namePatterns('А-ЯЁA-Z', 'а-яёa-z', 'g')
const unicodeNames = namePatterns('\\p{Lu}', '\\p{Ll}', 'gu', '\\p{L}')
// Share the lexical pass for identical action text only within one batch.
// Evidence, line numbers and decisions still belong to their respective scenes.
function readAction(text: string) {
  const patterns = simpleText(text) ? simpleNames : unicodeNames
  const hits = scan(text)
  const items = hits.map(({ cat, name }) => ({ cat, name }))
  let hit = 0
  const mentions: Pick<Mention, 'kind' | 'start' | 'name'>[] = []
  const mention = (name: string, kind: Mention['kind'], start: number) => mentions.push({ name, kind, start })
  // Only a corroborated name becomes a character when written in mixed case.
  for (const m of text.matchAll(patterns.caps)) {
    while (hit < hits.length && hits[hit].end <= m.index) hit++
    if (!ignore.test(m[0]) && (hit === hits.length || hits[hit].start >= m.index + m[0].length))
      mention(m[0], 'caps', m.index)
  }
  for (const m of text.matchAll(patterns.pair)) mention(m[1], 'pair', m.index)
  for (const m of text.matchAll(patterns.single)) mention(m[0], 'single', m.index)
  return { items, mentions }
}
function inspect(s: Scene, actions: Map<string, ReturnType<typeof readAction>>): Facts {
  const stored = cache.get(s.blocks)
  if (stored) return stored
  const facts: Facts = {
    items: new Map(),
    mentions: [],
    problems: [],
    characters: new Set(),
    pairs: new Set(),
    wordCount: 0,
  }
  const { items, mentions, problems, characters, pairs } = facts
  const blocks = s.blocks
    .map((b, index) => ({ b, index, text: plain(b).trim(), kind: b.attrs.kind }))
    .filter((o) => o.text)
  if (blocks[0]?.kind !== 'action')
    problems.push({
      body: true,
      title: 'Нет описания действия',
      detail: 'Начните сцену с описания действия после заголовка.',
      line: blocks[0]?.b.attrs.line || s.line,
    })
  for (const [i, { b, index, text, kind }] of blocks.entries()) {
    const line = b.attrs.line
    const prev = blocks[i - 1]?.kind,
      next = blocks[i + 1]?.kind
    facts.wordCount += text.match(/[\p{L}\d]+(?:[-’'][\p{L}\d]+)*/gu)?.length || 0
    function add(item: Item) {
      const id = itemKey(item)
      if (!items.has(id)) items.set(id, { ...item, manual: false, evidence: text, line })
    }
    function problem(title: string, detail: string, after?: Block[]) {
      problems.push({
        body: true,
        title,
        detail: 'Абзац ' + (index + 1) + '. ' + detail,
        line,
        fix: after ? changeText(s, index, after, true) : undefined,
      })
    }
    function mention(name: string, type: Mention['kind'], start = 0) {
      const id = key(name)
      if (!id) return
      mentions.push({
        name: formal(name),
        id,
        index,
        start,
        length: name.length,
        kind: type,
        reverse: type === 'pair' ? reverse(id) : undefined,
      })
      if (type === 'cue') characters.add(id)
      if (type === 'pair') pairs.add(id)
    }
    if (kind === 'cue') {
      const actor = speaker(text)
      mention(actor, 'cue')
      if (next !== 'aside' && next !== 'dialogue')
        problem('После имени нет реплики', 'Добавьте реплику или ремарку с репликой.')
      const extra = suffixOf(text).trim()
      if (actor && (text !== actor.toUpperCase() || b.attrs.colon)) {
        const after = [para('cue', actor.toUpperCase())]
        if (extra) after.push(para('aside', remark(extra)))
        problem(
          'Оформление имени',
          'Напишите имя прописными без двоеточия. Ремарку отделите от имени.',
          after,
        )
      }
    }
    if (kind === 'aside') {
      if (next !== 'dialogue' || !['cue', 'dialogue'].includes(prev))
        problem('Ремарка вне речи', 'Поставьте ремарку между именем и репликой или между частями реплики.')
      else if (remark(text) !== text)
        problem('Оформление ремарки', 'Проверьте скобки и строчную букву.', [para('aside', remark(text))])
    }
    if (kind === 'dialogue') {
      if (!['cue', 'aside', 'dialogue'].includes(prev))
        problem('Реплика без имени', 'Укажите говорящего перед репликой.')
      if (unwrap(text) !== text)
        problem('Кавычки вокруг реплики', 'Снимите внешнюю пару кавычек.', [para('dialogue', unwrap(text))])
    }
    if (kind === 'caption') {
      const title = text.replace(/^ТИТРЫ?\s*:\s*/iu, '')
      if (!title) problem('Пустой титр', 'Добавьте надпись.')
      else if (/^\(.*\)$/.test(title))
        problem('Скобки вокруг титра', 'Уберите скобки из надписи.', [
          para('caption', 'ТИТР: ' + title.slice(1, -1).trim()),
        ])
      else if (!text.startsWith('ТИТР: '))
        problem('Оформление титра', 'Начните блок словом «ТИТР:».', [para('caption', 'ТИТР: ' + title)])
    }
    if (kind === 'dialogue' && /^\([^)]+$/.test(text))
      problem('Незакрытая ремарка', 'Проверьте закрывающую скобку. Выделите ремарку отдельным абзацем.')
    if (kind !== 'action' && kind !== 'insert') continue
    const declared = declaredItems(text)
    if (declared.length) {
      for (const item of declared) add(item)
      continue
    }
    let action = actions.get(text)
    if (!action) {
      action = readAction(text)
      if (text.length <= 1024 && actions.size < 2048) actions.set(text, action)
    }
    for (const item of action.items) add(item)
    for (const m of action.mentions) mention(m.name, m.kind, m.start)
  }
  cache.set(s.blocks, facts)
  return facts
}
export function prepare(project: Project) {
  const actions = new Map<string, ReturnType<typeof readAction>>()
  return project.scenes.map((s) => inspect(s, actions))
}
export function seed(project: Project, facts: Facts[]) {
  project.scenes.forEach((s, i) => cache.set(s.blocks, facts[i]))
}

function matchesHeading(s: Scene) {
  const raw = extractDay(s.raw.trim()).text.replace(/^№?\s*\d+(?:[-.]\d+)*[\p{L}]?[.):\s–—-]+/u, '')
  const cleaned = raw.replace(/^(НАТ|ИНТ)\.\s*[-–—]\s*/u, '$1. ').replace(/\s+/g, ' ')
  const time = s.time.trim().toUpperCase()
  const slug = heading(s)
  if (cleaned === slug) return true
  if (!time || !cleaned.endsWith(' ' + time)) return false
  return cleaned.slice(0, -time.length).replace(/ [-–—] $/u, ' ') + time === slug
}
function inspectHeading(scene: Scene) {
  const { raw, number, place, location, time, dayConflict, confirmed, line } = scene
  const issues: Issue[] = []
  function add(title: string, detail: string, normalize = false) {
    issues.push({ scene, title, detail, line, normalize })
  }
  const missing = [
    !scene.number.trim() && 'номер',
    (scene.place === 'unknown' || scene.place === 'both') && 'один тип площадки (ИНТ. или НАТ.)',
    !scene.location.trim() && 'место',
    !scene.time.trim() && 'время',
  ].filter(Boolean)
  if (missing.length) add('Неполный заголовок', 'Укажите ' + missing.join(', ') + '.')
  const multiple =
    /(?:^|\s)(?:день|ночь|утро|вечер|day|night|morning|evening)\s*(?:[/–—-]|\s)\s*(?:день|ночь|утро|вечер|day|night|morning|evening)$/iu.test(
      scene.location + ' ' + scene.time,
    )
  if (multiple)
    add('Разное время суток', 'Оставьте одно время суток. При смене времени выделите новую сцену.')
  const precise = /\d{1,2}[:.]\d{2}/.test(scene.time) || /\d{1,2}:\d{2}/.test(scene.location)
  const date =
    /(?:^|\s)(?:\d{1,2}\.\d{1,2}\.\d{2,4}|\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря))(?:$|[.,\s])/iu.test(
      scene.location + ' ' + scene.time,
    )
  if (date) add('Дата в заголовке', 'Оставьте время суток и перенесите дату в титр.')
  const relative = /^(?:позже|непрерывно|продолжение|\d{4})$/iu.test(scene.time.trim())
  if (precise) add('Точное время в заголовке', 'Укажите время суток, а часы и минуты перенесите в титр.')
  if (relative)
    add('Уточните время суток', 'Укажите, когда происходит действие. Например, УТРО, ДЕНЬ, ВЕЧЕР или НОЧЬ.')
  if (scene.dayConflict)
    add('Разные сценарные дни', 'В исходнике указано ' + scene.dayConflict + '. Выберите день вручную.')
  if (
    !missing.length &&
    !multiple &&
    !date &&
    !precise &&
    !relative &&
    !scene.dayConflict &&
    scene.raw &&
    !scene.confirmed
  ) {
    if (!matchesHeading(scene)) add('Формат заголовка', scene.raw + ' → ' + heading(scene), true)
  }
  return {
    raw,
    number,
    place,
    location,
    time,
    dayConflict,
    confirmed,
    line,
    issues,
    numberKey: key(number),
    locationKey: 'location|' + key(location),
  }
}
// Duplicate numbers depend on order. Check them on every pass even when the
// individual heading and all its diagnostics are unchanged.
const headings = new WeakMap<Scene, ReturnType<typeof inspectHeading>>()
function checkHeading(scene: Scene, issues: Issue[], numbers: Set<string>) {
  let h = headings.get(scene)
  if (
    !h ||
    h.raw !== scene.raw ||
    h.number !== scene.number ||
    h.place !== scene.place ||
    h.location !== scene.location ||
    h.time !== scene.time ||
    h.dayConflict !== scene.dayConflict ||
    h.confirmed !== scene.confirmed ||
    h.line !== scene.line
  ) {
    h = inspectHeading(scene)
    headings.set(scene, h)
  }
  for (const issue of h.issues) issues.push(issue)
  if (h.numberKey && numbers.has(h.numberKey))
    issues.push({
      scene,
      title: 'Повтор номера',
      detail: 'Номер ' + scene.number + ' уже занят. Назначьте свободный номер.',
      line: scene.line,
      normalize: false,
    })
  numbers.add(h.numberKey)
  return h.locationKey
}
const decisionsCache = new WeakMap<
  Decision[],
  { aliases: Map<string, string>; resolved: Set<string>; length: number }
>()
function decisionIndex(ds: Decision[]) {
  const cached = decisionsCache.get(ds)
  if (cached && cached.length === ds.length) return cached
  const aliases = new Map<string, string>(),
    resolved = new Set<string>()
  for (const d of ds) {
    const a = key(d.a),
      b = key(d.b)
    resolved.add([a, b].sort().join('|'))
    if (d.chosen) {
      aliases.set(a, d.chosen)
      aliases.set(b, d.chosen)
    }
  }
  for (const [from, name] of aliases) {
    const target = aliases.get(key(name))
    if (target && target !== name) aliases.set(from, target)
  }
  const value = { aliases, resolved, length: ds.length }
  decisionsCache.set(ds, value)
  return value
}
// A cue or a reversed name in another scene may validate a mention here.
// The alias map is immutable per decision revision. Invalidate all automatic
// assignments if either set of supporting names changes. Manual overrides never
// enter this cache. Questions about first appearances always follow scene order.
type Assignments = {
  cues: Set<string>
  pairs: Set<string>
  scenes: WeakMap<Facts, Map<string, Found>>
}
const assignments = new WeakMap<Map<string, string>, Assignments>()
function sameNames(a: Set<string>, b: Set<string>) {
  if (a.size !== b.size) return false
  for (const id of a) if (!b.has(id)) return false
  return true
}
function assignmentCache(aliases: Map<string, string>, cues: Set<string>, pairs: Set<string>) {
  const last = assignments.get(aliases)
  if (last && sameNames(last.cues, cues) && sameNames(last.pairs, pairs)) return last.scenes
  const scenes = new WeakMap<Facts, Map<string, Found>>()
  assignments.set(aliases, { cues, pairs, scenes })
  return scenes
}
type RecordEntry = { id?: string; cat: Category | 'Локации'; name: string; scenes: Scene[] }
export function analyse(p: Project) {
  const facts = prepare(p)
  const issues: Issue[] = [],
    byScene = new Map<string, Found[]>(),
    records = new Map<string, RecordEntry>()
  const cues = new Set<string>(),
    pairs = new Set<string>(),
    first = new Map<string, string>()
  const numbers = new Set<string>(),
    seen = new Set<string>(),
    introduced = new Set<string>()
  const candidates = new Map<string, { s: Scene; m: Mention }>()
  const { aliases, resolved } = decisionIndex(p.decisions)
  const totalWords = facts.reduce((n, f) => n + f.wordCount, 0)
  for (const f of facts) {
    for (const id of f.characters) cues.add(id)
    for (const m of f.mentions) if (m.kind === 'caps') cues.add(m.id)
    for (const id of f.pairs) pairs.add(id)
  }
  const automatic = assignmentCache(aliases, cues, pairs)
  const enabled = new Set(p.scanCats?.length ? p.scanCats : cats)
  for (const [index, scene] of p.scenes.entries()) {
    const f = facts[index]
    const locationId = checkHeading(scene, issues, numbers)
    for (const issue of f.problems) issues.push({ ...issue, scene })
    const useCache = scene.manual.length === 0 && scene.hidden.length === 0
    const cached = useCache ? automatic.get(f) : undefined
    const items = cached ?? new Map<string, Found>()
    const hidden = scene.hidden.length ? new Set(scene.hidden) : undefined
    function add(id: string, item: Found) {
      if (item.manual || (!concealed(p, hidden, item, id) && !items.has(id))) items.set(id, item)
    }
    if (!cached)
      for (const [id, item] of f.items) {
        const alias = item.cat === 'Персонажи' && aliases.get(key(item.name))
        if (alias) add('Персонажи|' + key(alias), { ...item, name: alias })
        else add(id, item)
      }
    for (const m of f.mentions) {
      if (m.kind === 'single' && !cues.has(m.id)) continue
      if (m.kind === 'pair' && !cues.has(m.id) && !cues.has(m.reverse!) && !pairs.has(m.reverse!)) continue
      const alias = aliases.get(m.id)
      const id = alias ? key(alias) : m.id
      const name = alias || m.name
      const block = scene.blocks[m.index]
      if (m.kind === 'cue') {
        if (!seen.has(id) && !introduced.has(id)) {
          const candidate = candidates.get(id)
          let fix: Replacement | undefined
          if (candidate) {
            const { m: other, s } = candidate
            const original = plain(s.blocks[other.index])
            const at = original.indexOf(original.trim()) + other.start
            const text =
              original.slice(0, at) +
              original.slice(at, at + other.length).toUpperCase() +
              original.slice(at + other.length)
            fix = changeText(s, other.index, [para('action', text)], false)
          }
          issues.push({
            scene: fix ? candidate!.s : scene,
            body: true,
            title: 'Проверьте первое появление',
            detail:
              'До первой реплики «' +
              name.toUpperCase() +
              '» в сцене ' +
              scene.number +
              ' представьте героя прописными в описании действия.',
            line: fix ? candidate!.s.blocks[fix.index].attrs.line : block.attrs.line,
            fix,
          })
        }
        seen.add(id)
      } else if (block.attrs.kind === 'action') {
        if (m.kind === 'caps') introduced.add(id)
        else if (!candidates.has(id)) candidates.set(id, { m, s: scene })
      }
      if (cached) continue
      const itemId = 'Персонажи|' + id
      if (!items.has(itemId))
        add(itemId, { cat: 'Персонажи', name, evidence: plain(block), manual: false, line: block.attrs.line })
    }
    for (const i of scene.manual) {
      const name = i.cat === 'Персонажи' ? aliases.get(key(i.name)) || i.name : i.name
      add(itemKey({ cat: i.cat, name }), { cat: i.cat, name, evidence: 'Добавлено вручную', manual: true })
    }
    if (useCache && !cached) automatic.set(f, items)
    const visible = [...items.values()].filter((item) => item.manual || enabled.has(item.cat))
    byScene.set(scene.id, visible)
    if (scene.location) {
      const id = locationId
      if (!records.has(id))
        records.set(id, {
          id: findCatalog(p, 'Локации', scene.location)?.id,
          cat: 'Локации',
          name: scene.location,
          scenes: [],
        })
      records.get(id)!.scenes.push(scene)
    }
    for (const item of visible) {
      const id = itemKey(item)
      let record = records.get(id)
      if (!record) {
        record = { id: entryId(p, item), cat: item.cat, name: item.name, scenes: [] }
        records.set(id, record)
        if (item.cat === 'Персонажи') {
          const parts = key(item.name).replaceAll('ё', 'е').split(' ')
          if (parts.length <= 3) {
            const signature = parts.sort().join('|')
            const a = first.get(signature)
            if (!a) first.set(signature, item.name)
            else if (!resolved.has([key(a), key(item.name)].sort().join('|'))) {
              issues.push({
                scene,
                title: 'Возможно, это один персонаж',
                detail: a + ' / ' + item.name,
                line: item.line,
                pair: { a, b: item.name, chosen: '' },
              })
            }
          }
        }
      }
      record.scenes.push(scene)
    }
  }
  const flagged = new Set(issues.map((i) => i.scene.id))
  return { byScene, records: [...records.values()], issues, flagged, totalWords }
}

export function applyFixes(scenes: Scene[], issues: Issue[]) {
  const headers = new Set<string>()
  const edits = new Map<string, Map<number, Replacement>>()
  for (const issue of issues) {
    if (issue.normalize) headers.add(issue.scene.id)
    const fix = issue.fix
    if (!fix) continue
    if (!edits.has(fix.sceneId)) edits.set(fix.sceneId, new Map())
    edits.get(fix.sceneId)!.set(fix.index, fix)
  }
  return scenes.map((s) => {
    const changes = edits.get(s.id)
    if (!changes && !headers.has(s.id)) return s
    const blocks = changes
      ? s.blocks.flatMap((b, i) => {
          const fix = changes.get(i)
          return fix && plain(b) === fix.before ? fix.after : [b]
        })
      : s.blocks
    return { ...s, blocks, confirmed: s.confirmed || headers.has(s.id) }
  })
}
export type Analysis = ReturnType<typeof analyse>
