import {
  create,
  formal,
  newScene,
  para,
  titleCase,
  key,
  type Place,
  type Scene,
  type Block,
} from './model.ts'

import { declaredItems } from './dictionary.ts'
import { dayLine, extractDay } from './days.ts'
import { prepareImport } from './fountain.ts'
import { syncCatalog } from './catalog.ts'
const markers: Record<string, Place> = {
  НАТ: 'ext',
  НТА: 'ext',
  ИТН: 'int',
  ЕХТ: 'ext',
  HАТ: 'ext',
  HAТ: 'ext',
  НAТ: 'ext',
  НАТУРA: 'ext',
  НAT: 'ext',
  НАT: 'ext',
  HАT: 'ext',
  ИHТ: 'int',
  ИНT: 'int',
  ИHT: 'int',
  IНТ: 'int',
  IНT: 'int',
  ЕXT: 'ext',
  EХT: 'ext',
  НАТУРА: 'ext',
  ЭКСТ: 'ext',
  EXT: 'ext',
  NT: 'ext',
  НТ: 'ext',
  EXTERIOR: 'ext',
  ИНТ: 'int',
  ИНТЕРЬЕР: 'int',
  INT: 'int',
  INTERIOR: 'int',
  ПАВ: 'studio',
  ПАВИЛЬОН: 'studio',
  СТУДИЯ: 'studio',
  'I/E': 'both',
  'E/I': 'both',
}
const glyphs: Record<string, readonly string[]> = {
  А: ['А', 'A'],
  A: ['А', 'A'],
  В: ['В', 'B'],
  B: ['В', 'B'],
  Е: ['Е', 'E'],
  E: ['Е', 'E'],
  Н: ['Н', 'H', 'N'],
  H: ['Н', 'H', 'N'],
  N: ['Н', 'H', 'N'],
  К: ['К', 'K'],
  K: ['К', 'K'],
  М: ['М', 'M'],
  M: ['М', 'M'],
  О: ['О', 'O'],
  O: ['О', 'O'],
  Р: ['Р', 'P'],
  P: ['Р', 'P'],
  С: ['С', 'C'],
  C: ['С', 'C'],
  Т: ['Т', 'T'],
  T: ['Т', 'T'],
  Х: ['Х', 'X'],
  X: ['Х', 'X'],
  І: ['І', 'I'],
  I: ['І', 'I'],
}
function spellings(code: string) {
  let acc = ['']
  for (const ch of code.toUpperCase()) {
    const opts = glyphs[ch] ?? [ch]
    acc = acc.flatMap((prefix) => opts.map((glyph) => prefix + glyph))
  }
  return acc
}
for (const [code, place] of Object.entries({ ...markers }))
  for (const form of spellings(code)) markers[form] ??= place
const unit = Object.keys(markers)
  .sort((a, b) => b.length - a.length)
  .join('|')
const prefix = new RegExp(`^(${unit})(?:\\.?\\s*[/+]\\s*(${unit}))?(?=[.\\s,:–—-]|$)[.\\s,:–—-]*`, 'iu')
const day =
  /(?:^|[\s.:\-–—,]+)(раннее утро|поздний вечер|день|ночь|утро|вечер|рассвет|восход|закат|сумерки|полдень|полночь|позже|продолжение|непрерывно|day|night|morning|evening|dawn|dusk|continuous)\s*[.,]*$/iu
const times: Record<string, string> = {
  day: 'День',
  night: 'Ночь',
  morning: 'Утро',
  evening: 'Вечер',
  dawn: 'Рассвет',
  dusk: 'Сумерки',
  continuous: 'Непрерывно',
}
export function readHeading(line: string) {
  // A prose paragraph is not a candidate for a slug. Avoid suffix regexes on pasted long lines.
  if (line.length > 2048) return
  let rest = line.trim().replace(/^\.(?=\p{L})/u, '')
  const suffix = rest.match(/\s+#([^#]+)#\s*$/)
  if (suffix) rest = rest.slice(0, suffix.index)
  let parsed = extractDay(rest)
  rest = parsed.text
  const label = /^(сцена|эпизод|блок|сюжет)\s*(?=№?\s*\d)/iu.exec(rest)
  rest = rest.slice(label?.[0].length ?? 0)
  const number = /^№?\s*(\d+(?:[-.]\d+)*[\p{L}]?)(?:[.):\s–—-]+|$)/u.exec(rest)
  rest = rest.slice(number?.[0].length ?? 0)
  if (number && !parsed.storyDay && !parsed.dayConflict) {
    parsed = extractDay(rest)
    rest = parsed.text
  }
  const m = prefix.exec(rest)
  if (!m && !label) {
    // Numbered all-caps locations qualify without a time. Unnumbered ones need a dash before time.
    const probable =
      /^[\p{L}\d][\p{L}\d\s«»"'.-]*\s[—–-]\s+(?:ДЕНЬ|НОЧЬ|УТРО|ВЕЧЕР|DAY|NIGHT|MORNING|EVENING)$/u.test(rest)
    if (rest !== rest.toUpperCase()) return
    if (number) {
      if (!rest.trim()) return
    } else if (!probable || !day.test(rest)) return
  }
  if (label && !m && !rest.trim()) return
  if (
    m &&
    !label &&
    !number &&
    /^(студия|павильон|интерьер|натура)$/iu.test(m[1]) &&
    !day.test(rest) &&
    !rest.startsWith(m[1] + '.')
  )
    return
  const place: Place = m ? (m[2] ? 'both' : markers[m[1].toUpperCase()]) : 'unknown'
  rest = rest.slice(m?.[0].length ?? 0).trim()
  const t = /(?:^|\s+(?:[–—-]\s*)?)(\d{4},\s*ВОСПОМИНАНИЕ|\d{1,2}[:.]\d{2})$/iu.exec(rest) ?? day.exec(rest)
  const reversed = !t
    ? /^(день|ночь|утро|вечер|day|night|morning|evening)(?:\s*[-—–.,:]\s*|\s+)(.+)$/iu.exec(rest)
    : null
  const rawTime = t?.[1] || reversed?.[1] || ''
  if (reversed) rest = reversed[2]
  const time = times[key(rawTime)] ?? titleCase(rawTime.toUpperCase())
  const location = titleCase(
    rest
      .slice(0, t?.index)
      .trim()
      .replace(/[.,\s—–-]+$/, ''),
  )
  return {
    storyDay: parsed.storyDay,
    dayConflict: parsed.dayConflict,
    number: number?.[1] || suffix?.[1] || '',
    location,
    place,
    time,
    raw: line,
  }
}
export const cueText = (s: string) =>
  s
    .trim()
    .replace(/[:：]$/u, '')
    .trimEnd()
const cueSuffix = /\s*(\([^()]+\))\s*$/u
export const speaker = (s: string) => formal(cueText(s).replace(cueSuffix, '').replace(/^@/, '').trim())
export const suffixOf = (s: string) => cueText(s).match(cueSuffix)?.[0] ?? ''
const name = /^[\p{L}][\p{L}'’\d-]*(?:\s+[\p{L}\d][\p{L}'’\d-]*){0,3}$/u
function looksLikeName(s: string) {
  return (
    s.length <= 64 &&
    name.test(s) &&
    (s === s.toUpperCase() || s.split(/\s+/).every((w) => /^\p{Lu}[\p{Ll}-]*$/u.test(w)))
  )
}
const jump = /^(?:ЗТМ|ЗАТЕМНЕНИЕ|СКЛЕЙКА|ПЕРЕХОД|CUT TO|FADE (?:OUT|IN)|DISSOLVE TO)[.:]?\s*$/iu
export function readBlocks(lines: string[], offset = 0): Block[] {
  const result: Block[] = []
  let talking = false
  let waitingForCaption = false
  function addSpeech(text: string) {
    const inline = /^\(([^()]+)\)\s*(.*)$/.exec(text)
    if (!inline) {
      result.push(para('dialogue', text))
      return
    }
    result.push(para('aside', '(' + inline[1] + ')'))
    if (inline[2]) result.push(para('dialogue', inline[2]))
  }
  for (const [i, line] of lines.entries()) {
    const t = line.trim()
    if (!t) {
      talking = result.at(-1)?.attrs.kind === 'cue'
      continue
    }
    if (waitingForCaption) {
      result[result.length - 1] = { ...para('caption', 'ТИТР: ' + t), attrs: result[result.length - 1].attrs }
      waitingForCaption = false
      continue
    }
    const begin = result.length
    const next = lines[i + 1]?.trim()
    const cue = t.replace(/[:：]$/u, '').trim()
    const before = cue.replace(cueSuffix, '')
    const inline = /^([^:]{1,64}):\s*(.+)$/u.exec(t)
    if (/^ТИТРЫ?\s*:\s*$/iu.test(t)) {
      result.push(para('caption', 'ТИТР:'))
      talking = false
      waitingForCaption = true
    } else if (t.startsWith('!') && t.length > 1) {
      result.push(para('action', t.slice(1)))
      talking = false
    } else if (/^КОНЕЦ ВОСПОМИНАНИЯ$/iu.test(t)) {
      result.push(para('transition', t))
      talking = false
    } else if (jump.test(t) || t.startsWith('>')) {
      result.push(para('transition', t))
      talking = false
    } else if (/^(ТИТРЫ?|ВИДЕОВСТАВКА|ВСТАВКА|ЗКТ|ЗА КАДРОМ)\s*:/iu.test(t)) {
      result.push(para(/^Т/iu.test(t) ? 'caption' : /^В/iu.test(t) ? 'insert' : 'voice', t))
      talking = false
    } else if (declaredItems(t).length) {
      result.push(para('action', t))
      talking = false
    } else if (dayLine(t)) {
      result.push(para('action', t))
      talking = false
    } else if (inline && looksLikeName(inline[1].replace(cueSuffix, ''))) {
      result.push(para('cue', inline[1]))
      addSpeech(inline[2])
      talking = false
    } else if (
      t.startsWith('@') ||
      ((next || t !== cue || (before === before.toUpperCase() && !!lines[i + 2]?.trim() && !talking)) &&
        looksLikeName(before) &&
        !jump.test(next || '') &&
        (!talking || before === before.toUpperCase() || t !== cue))
    ) {
      result.push(para('cue', cue.replace(/^@/, '')))
      talking = true
    } else if (/^\(.+\)$/.test(t)) {
      result.push(para('aside', t))
    } else if (talking) addSpeech(t)
    else result.push(para('action', t))
    for (let j = begin; j < result.length; j++) {
      const attrs = result[j].attrs
      if (offset) attrs.line = offset + i
      if (attrs.kind === 'cue' && /[:：]/u.test(t)) attrs.colon = true
    }
  }
  return result.length ? result : [para('action')]
}
export function parse(source: string, title: string) {
  const p = create(title)
  p.source = source
  const lines = prepareImport(source.replace(/^\ufeff/, '')).split(/\r\n?|\n/)
  const scenes: Scene[] = []
  let start = 0,
    sectionDay = ''
  const body: string[] = []
  let inBody = false,
    localDay = ''
  for (const [i, line] of lines.entries()) {
    const mark = dayLine(line)
    if (mark) {
      // A stand-alone heading before a scene scopes the following section.
      // A label just below a slug belongs only to that scene.
      const current = scenes.at(-1)
      let next = i + 1
      while (next < lines.length && !lines[next].trim()) next++
      if (next < lines.length && readHeading(lines[next])) {
        sectionDay = mark
        body.push('')
        continue
      }
      if (current && !inBody) {
        const own = localDay
        if (own && own !== mark) {
          current.dayConflict = own + ' / ' + mark
          current.storyDay = ''
        } else if (!current.dayConflict) {
          current.storyDay = mark
          localDay = mark
        }
        body.push('')
        continue
      }
    }
    const h = readHeading(line)
    if (!h) {
      body.push(line)
      if (line.trim()) inBody = true
      continue
    }
    if (scenes.length) scenes.at(-1)!.blocks = readBlocks(body, start + 1)
    else p.intro = body.join('\n')
    body.length = 0
    inBody = false
    localDay = h.storyDay
    const s = { ...newScene(''), ...h, line: i + 1 }
    if (!s.storyDay && !s.dayConflict) s.storyDay = sectionDay
    if (!s.number) s.number = String(scenes.length + 1)
    scenes.push(s)
    start = i + 1
  }
  p.scenes = scenes.length ? scenes : p.scenes
  p.scenes.at(-1)!.blocks = readBlocks(body, start + 1)
  return syncCatalog(p)
}
