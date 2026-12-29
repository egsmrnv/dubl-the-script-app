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

const markers: Record<string, Place> = {
  НАТ: 'ext',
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
const unit = Object.keys(markers)
  .sort((a, b) => b.length - a.length)
  .join('|')
const prefix = new RegExp(`^(${unit})(?:\\.?\\s*[/+]\\s*(${unit}))?(?=[.\\s:–—-]|$)[.\\s:–—-]*`, 'iu')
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
  let rest = line.trim().replace(/^\.(?=\p{L})/u, '')
  const suffix = rest.match(/\s+#([^#]+)#\s*$/)
  if (suffix) rest = rest.slice(0, suffix.index)
  const label = /^(сцена|эпизод|блок|сюжет)\s*(?=№?\s*\d)/iu.exec(rest)
  rest = rest.slice(label?.[0].length ?? 0)
  const number = /^№?\s*(\d+(?:[-.]\d+)*[\p{L}]?)(?:[.):\s–—-]+|$)/u.exec(rest)
  rest = rest.slice(number?.[0].length ?? 0)
  const m = prefix.exec(rest)
  if (!m && !label && !(number && day.test(rest) && rest === rest.toUpperCase())) return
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
  const time = t ? (times[key(t[1])] ?? titleCase(t[1].toUpperCase())) : ''
  const location = titleCase(
    rest
      .slice(0, t?.index)
      .trim()
      .replace(/[.,\s—–-]+$/, ''),
  )
  return { number: number?.[1] || suffix?.[1] || '', location, place, time, raw: line }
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
export function readBlocks(lines: string[]): Block[] {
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
      result[result.length - 1] = para('caption', 'ТИТР: ' + t)
      waitingForCaption = false
      continue
    }
    const next = lines[i + 1]?.trim()
    const cue = t.replace(/[:：]$/u, '').trim()
    const before = cue.replace(cueSuffix, '')
    const inline = /^([^:]{1,64}):\s*(.+)$/u.exec(t)
    if (/^ТИТРЫ?\s*:\s*$/iu.test(t)) {
      result.push(para('caption', 'ТИТР:'))
      talking = false
      waitingForCaption = true
    } else if (/^КОНЕЦ ВОСПОМИНАНИЯ$/iu.test(t)) {
      result.push(para('transition', t))
      talking = false
    } else if (jump.test(t) || t.startsWith('>')) {
      result.push(para('transition', t))
      talking = false
    } else if (/^(ТИТРЫ?|ВИДЕОВСТАВКА|ВСТАВКА|ЗКТ|ЗА КАДРОМ)\s*:/iu.test(t)) {
      result.push(para(/^Т/iu.test(t) ? 'caption' : /^В/iu.test(t) ? 'insert' : 'voice', t))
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
  }
  return result.length ? result : [para('action')]
}
export function parse(source: string, title: string) {
  const p = create(title)
  p.source = source
  const lines = source.replace(/^\ufeff/, '').split(/\r\n?|\n/)
  const scenes: Scene[] = []
  let start = 0
  for (const [i, line] of lines.entries()) {
    const h = readHeading(line)
    if (!h) continue
    if (scenes.length) scenes.at(-1)!.blocks = readBlocks(lines.slice(start, i))
    else p.intro = lines.slice(0, i).join('\n')
    const s = { ...newScene(''), ...h, line: i + 1 }
    if (!s.number) s.number = String(scenes.length + 1)
    scenes.push(s)
    start = i + 1
  }
  p.scenes = scenes.length ? scenes : p.scenes
  p.scenes.at(-1)!.blocks = readBlocks(lines.slice(start))
  return p
}
