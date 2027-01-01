import { cats, key, plain, type Block, type Category, type Item } from './model.ts'
import { catalogue, phrases } from './catalogue.ts'
import { russian } from '../lexicon.ts'

const title = (s: string) => s[0].toUpperCase() + s.slice(1)
const fold = (s: string) => s.replaceAll('ё', 'е')
type Entry = { item: Item; plural: boolean }
const entries = new Map<string, Entry>()
for (const [cat, section] of Object.entries(catalogue)) {
  for (const term of section.trim().split(/\s+/)) {
    const [lemma, name = lemma] = term.split(':')
    const plural = (cat === 'Массовка' && name !== lemma) || lemma === 'шаг'
    entries.set(fold(lemma), { item: { cat: cat as Category, name: title(name) }, plural })
  }
}

// Extra forms for production vocabulary absent from the pinned release.
// Generate only the explicitly listed paradigms. Never infer an arbitrary stem.
const additional = new Map<string, string>()
function addForms(bases: string, cut: number, endings: string) {
  for (const base of bases.split(' ')) {
    const stem = fold(base.slice(0, base.length - cut))
    for (const ending of endings.split(' ')) additional.set(stem + ending, fold(base))
  }
}
addForms(
  'полароид степлер клатч вейп круассан хот-дог ковролин каремат геймпад пауэрбанк шуруповёрт саморез штык-нож электрошокер минивэн электровелосипед электросамокат гидроцикл свитшот гидрокостюм лабрадор ротвейлер коптер видеорегистратор видеоплеер радиомикрофон радар-детектор',
  0,
  'а у е ом ы ов ам ами ах',
)
addForms('байк заварник нотник телевизорчик зарядник велосипедик', 0, 'а у е ом и ов ам ами ах')
addForms(
  'визитница конфетница кофемашина салфетница шаурма изолента бандана экшен-камера сим-карта котяра',
  1,
  'у ы е ой ою ам ами ах',
)
addForms(
  'фоторамка лотерейка барсетка мультиварка шлифмашина наждачка ночнушка тапочка',
  1,
  'у и е ой ою ам ами ах',
)
addForms('бокорезы легинсы берцы', 1, 'ов ам ами ах')
addForms('хромакей', 1, 'я ю е ем и ев ям ями ях')
addForms('моноколесо', 1, 'а у е ом ам ами ах')
for (const [lemma, forms] of Object.entries({
  крысёныш: 'крысёныша крысёнышем крысёнышу крысёныши крысёнышей',
  тапочка: 'тапочек',
  фоторамка: 'фоторамок',
  барсетка: 'барсеток',
  мультиварка: 'мультиварок',
  кофемашина: 'кофемашин',
  визитница: 'визитниц',
  'сим-карта': 'сим-карт',
  кроссовок: 'кроссовка кроссовку кроссовки кроссовкой кроссовок кроссовкам кроссовками кроссовках',
  'кресло-каталка': 'кресла-каталки кресле-каталке креслу-каталке креслом-каталкой креслами-каталками',
  ожерелие: 'ожерелье ожерелья ожерельем ожерелий ожерельями',
  нунчаки: 'нунчаков нунчаками нунчаках',
  бубнение: 'бубнения бубнением',
  кукареканье: 'кукареканья кукареканьем',
}))
  for (const form of forms.split(' ')) additional.set(fold(form), fold(lemma))

// The first lemma narrows the search to the relevant two-word expressions.
const compounds = new Map<string, Map<string, Item>>()
for (const [cat, name, first, last] of phrases) {
  let group = compounds.get(fold(first))
  if (!group) compounds.set(fold(first), (group = new Map()))
  group.set(fold(last), { cat, name })
}
type Token = { item?: Item; compounds?: Map<string, Item>; lemmas: string[] }
const cache = new Map<string, Token>()
const numbers =
  /^(?:\d+|один|два|три|четыре|пять|шесть|семь|восемь|девять|десять|двадцать|тридцать|сорок|пятьдесят|сто|тысяча|несколько|пару|сколько|много|через)$/u
// Unaccented homographs with common verbs need an extra cue to become a resource.
function inContext(item: Item | undefined, word: string, previous: string) {
  if (!item) return
  if (word === 'берёт') return
  if (
    word === 'потом' &&
    !/^(?:капл[яиюе]|капли|капель|запах|запаха|запахом|обливаясь|покрыт|покрытый)$/u.test(previous)
  )
    return
  if (
    word === 'берет' &&
    !/^(?:на|в|под|её|свой|этот|красный|синий|чёрный|черный|зеленый|зелёный|снимает|надевает|поправляет|держит|лежит)$/.test(
      previous,
    )
  )
    return
  if (
    word === 'жгут' &&
    !/^(?:на|в|с|резиновый|медицинский|накладывает|затягивает|снимает|лежит)$/.test(previous)
  )
    return
  if ((word === 'мыла' || word === 'мыло') && /^(?:она|мама|бабушка|это)$/.test(previous)) return
  if ((item.name === 'Часы' || item.name === 'Очки' || item.name === 'Шаги') && numbers.test(previous)) return
  if (
    word === 'часов' &&
    !/^(?:бой|тиканье|ремешок|стрелки|циферблат|звон|наручных|настенных|карманных)$/.test(previous)
  )
    return
  if (word === 'шагов' && !/^(?:шум|звук|эхо|гул|топот|стук|чужих|тяжёлых|тяжелых)$/.test(previous)) return
  if (word === 'часами' && !/^(?:с|за|над|под|перед|наручными|настенными|карманными)$/.test(previous)) return
  return item
}
function resolve(word: string): Token {
  const cached = cache.get(word)
  if (cached) return cached
  const readings = russian.lookup(word)
  const lower = fold(word)
  const lemmas: string[] = [lower]
  let item: Item | undefined
  let group = compounds.get(lower)
  const direct = entries.get(additional.get(lower) ?? lower)
  if (direct && !direct.plural) item = direct.item
  for (const r of readings) {
    if (r.proper) continue
    const lemma = fold(r.lemma)
    if (!lemmas.includes(lemma)) lemmas.push(lemma)
    group ??= compounds.get(lemma)
    if (item || r.pos !== 'NOUN') continue
    const match = entries.get(lemma)
    if (match && (!match.plural || r.plural)) item = match.item
  }
  const value = { item, compounds: group, lemmas }
  if (cache.size >= 16384) cache.clear()
  if (word.length <= 80) cache.set(word, value)
  return value
}

// Keep offsets in the original UTF-16 string, including a decomposed ё.
const words = /[\p{L}\p{N}\p{M}]+(?:[-‐‑][\p{L}\p{N}\p{M}]+)*/gu
// The simple path excludes combining marks and non-Russian alphabets.
const simpleWords = /[a-zA-Zа-яА-ЯёЁ0-9]+(?:-[a-zA-Zа-яА-ЯёЁ0-9]+)*/g
export function simpleText(text: string) {
  return !/[^\x00-\x7fа-яА-ЯёЁ «»—–…„“”№]/.test(text)
}
function normal(token: string) {
  const lower = token.toLowerCase()
  return /[‐‑\u0300-\u036f]/.test(lower) ? lower.normalize('NFC').replace(/[‐‑]/g, '-') : lower
}
export type Hit = Item & { start: number; end: number }
export function scan(text: string): Hit[] {
  const hits: Hit[] = []
  let prev: Token | undefined,
    start = 0,
    end = 0,
    last = ''
  const simple = simpleText(text)
  const pattern = simple ? simpleWords : words
  pattern.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = pattern.exec(text))) {
    const word = simple ? m[0].toLowerCase() : normal(m[0])
    const current = resolve(word)
    const adjacent =
      prev &&
      (prev.compounds || current.item) &&
      ((m.index === end + 1 && text.charCodeAt(end) === 32) || /^\s+$/u.test(text.slice(end, m.index)))
    const next = m.index + m[0].length
    if (adjacent && prev?.compounds) {
      const group = prev.compounds
      const match = current.lemmas.find((l) => group.has(l))
      if (match) {
        if (hits.at(-1)?.start === start) hits.pop()
        const compound = group.get(match)!
        const before = hits.at(-1)
        if (
          compound.name === 'Скорая помощь' &&
          before?.name === 'Машина' &&
          /^\s+$/u.test(text.slice(before.end, start))
        ) {
          start = before.start
          hits.pop()
        }
        hits.push({ ...compound, start, end: next })
        prev = undefined
        continue
      }
    }
    const item = inContext(current.item, word, adjacent ? last : '')
    if (item) hits.push({ ...item, start: m.index, end: next })
    prev = current
    last = word
    start = m.index
    end = next
  }
  return withoutNegated(text, hits, simple)
}
const modifierWords =
  /^(?:свой|своя|своё|свои|своего|своей|своих|этот|эта|это|эти|этого|этой|этих|тот|та|то|те|такой|такая|такое|такие|никакой|никакая|никакого|весь|вся|всё|все|всего|всей|всех|его|её|их|мой|моя|моё|мои|твой|наш|ваш)$/u
function modifier(word: string) {
  if (modifierWords.test(word)) return true
  const readings = russian.lookup(word)
  if (!readings.length) return false
  const content = readings.filter((r) => !r.proper)
  return (
    content.some((r) => ['ADJF', 'ADJS', 'NUMR', 'NPRO', 'PRTF', 'COMP'].includes(r.pos)) &&
    !content.some((r) => r.pos === 'VERB')
  )
}
function onlySpace(text: string, from: number, to: number) {
  return from <= to && /^\s*$/u.test(text.slice(from, to))
}
function withoutNegated(text: string, hits: Hit[], simple: boolean) {
  const pattern = simple ? simpleWords : words
  pattern.lastIndex = 0
  const tokens = [...text.matchAll(pattern)].map((m) => ({
    word: simple ? m[0].toLowerCase() : normal(m[0]),
    start: m.index,
    end: m.index + m[0].length,
  }))
  const kept: Hit[] = []
  let scopeEnd = -1
  for (const hit of hits) {
    if (scopeEnd >= 0) {
      const gap = text.slice(scopeEnd, hit.start)
      if (/^[\s,]*(?:и|или)?[\s,]*$/iu.test(gap) && !/[.!?;:]/u.test(gap)) {
        scopeEnd = hit.end
        continue
      }
      scopeEnd = -1
    }
    let i = tokens.length - 1
    while (i >= 0 && tokens[i].start >= hit.start) i--
    let edge = hit.start
    while (
      i >= 0 &&
      modifier(tokens[i].word) &&
      onlySpace(text, tokens[i].end, edge) &&
      !hits.some((item) => item.start === tokens[i].start)
    ) {
      edge = tokens[i].start
      i--
    }
    const prev = tokens[i]
    const negated =
      !!prev &&
      /^(?:без|нет)$/u.test(prev.word) &&
      onlySpace(text, prev.end, edge) &&
      !(
        prev.word === 'без' &&
        i > 0 &&
        tokens[i - 1].word === 'не' &&
        onlySpace(text, tokens[i - 1].end, prev.start)
      )
    if (negated) {
      scopeEnd = hit.end
      continue
    }
    kept.push(hit)
  }
  return kept
}

// Offer the full noun vocabulary to the author without inserting every noun into the report.
export function nounOptions(input: string) {
  const word = input.trim().toLowerCase()
  if (!word || word.length > 80) return []
  const nouns = russian.lookup(word).filter((r) => r.pos === 'NOUN' && !r.proper)
  if (nouns.some((r) => r.lemma === word)) return []
  return [...new Set(nouns.map((r) => title(r.lemma)))]
}

// Run only when the add dialog opens. Keep every unmatched noun available even
// if it has no production category. The editor decides what belongs in the report.
export function sceneNouns(blocks: Block[], items: Item[]) {
  const known = new Set(items.map((i) => key(i.name)))
  const choices = new Map<string, string>()
  const visited = new Set<string>()
  for (const block of blocks) {
    if (block.attrs.kind !== 'action' && block.attrs.kind !== 'insert') continue
    const text = plain(block)
    if (declaredItems(text).length) continue
    const hits = scan(text)
    let i = 0
    for (const m of text.matchAll(words)) {
      while (i < hits.length && hits[i].end <= m.index) i++
      if (i < hits.length && hits[i].start <= m.index) continue
      const word = normal(m[0])
      if (word.length < 3 || word.length > 80 || visited.has(word)) continue
      visited.add(word)
      const readings = russian.lookup(word)
      if (readings.some((r) => r.proper || ['VERB', 'PREP', 'CONJ', 'PRCL', 'ADVB'].includes(r.pos))) continue
      for (const r of readings) {
        if (r.pos !== 'NOUN' || known.has(r.lemma) || choices.has(r.lemma)) continue
        choices.set(r.lemma, m[0])
      }
    }
  }
  return Array.from(choices, ([lemma, form]) => ({ name: title(lemma), form }))
}
const labels = new Map(cats.map((c) => [key(c), c]))
labels.set('костюм', 'Костюмы')
labels.set('герои', 'Персонажи')
labels.set('действующие лица', 'Персонажи')
labels.set('sfx', 'Спецэффекты')
export function declaredItems(text: string): Item[] {
  const end = text.indexOf(':')
  if (end < 1 || end > 24) return []
  const cat = labels.get(key(text.slice(0, end)))
  if (!cat) return []
  return text
    .slice(end + 1)
    .split(/[,;]/)
    .map((s) => s.trim().replace(/[.]+$/u, ''))
    .filter(Boolean)
    .map((name) => ({ cat, name }))
}
