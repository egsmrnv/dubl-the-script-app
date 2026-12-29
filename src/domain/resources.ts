import {
  heading,
  itemKey,
  key,
  plain,
  formal,
  type Item,
  type Category,
  type Project,
  type Scene,
  type Decision,
  type Block,
} from './model.ts'
import { speaker, suffixOf } from './parser.ts'

// Each pattern matches a whole token. Do not infer a prop from a line of dialogue.
const dictionary: Partial<Record<Category, Record<string, string>>> = {
  Реквизит: {
    Чемодан: 'чемодан',
    Билет: 'билет',
    Телефон: 'телефон',
    Смартфон: 'смартфон',
    Пистолет: 'пистолет',
    Паспорт: 'паспорт',
    Фотоаппарат: 'фотоаппарат',
    Конверт: 'конверт',
    Стакан: 'стакан',
    Микрофон: 'микрофон',
    Рюкзак: 'рюкзак',
    Ноутбук: 'ноутбук',
    Ключ: 'ключ(?:а|и|ей|ом|е|ами)?',
    Нож: 'нож(?:а|и|ей|ом|е|ами)?',
    Сумка: 'сумк[ауиеой]+',
    Чашка: 'чашк[ауиеой]+',
    Книга: 'книг[ауиеой]+',
    Письмо: 'письм(?:о|а|у|ом|е|ами)',
    Часы: 'час(?:ы|ами)',
    Зонт: 'зонт',
    Бутылка: 'бутылк[ауиеой]+',
    Фонарь: 'фонар(?:ь|я|е|ём|ем|и)',
    Газета: 'газет[ауыеой]+',
  },
  Транспорт: {
    Автобус: 'автобус',
    Автомобиль: 'автомобил(?:ь|я|ю|е|ем|и|ей|ях|ями)',
    Машина: 'машин[ауыоеий]+',
    Такси: 'такси',
    Мотоцикл: 'мотоцикл',
    Велосипед: 'велосипед',
    Поезд: 'поезд',
    Грузовик: 'грузовик',
    Самолёт: 'самол[её]т(?:а|ом|у|е|ы|ов)?',
    Трамвай: 'трамва[йяеюи]',
  },
  Костюмы: {
    Куртка: 'куртк[ауиеой]+',
    Пальто: 'пальто',
    Костюм: 'костюм',
    Рубашка: 'рубашк[ауиеой]+',
    Платье: 'плать(?:е|я|ем|ю|ев)',
    Шляпа: 'шляп[ауыеой]+',
  },
  Грим: { Синяк: 'синяк', Парик: 'парик', Шрам: 'шрам', Грим: 'грим' },
  Массовка: { Толпа: 'толп[ауыеой]+', Прохожие: 'прохож(?:ие|их|ими)', Зрители: 'зрител(?:и|ей|ями)' },
  Животные: { Собака: 'собак[ауиеой]+', Кот: 'кот', Кошка: 'кошк[ауиеой]+', Лошадь: 'лошад(?:ь|и|ью|ей)' },
  Спецэффекты: { Взрыв: 'взрыв', Дым: 'дым', Пожар: 'пожар', Молния: 'молни[яиюей]+' },
  Звук: {
    Сирена: 'сирен[ауыеой]+',
    Выстрел: 'выстрел',
    Гром: 'гром',
    Аплодисменты: 'аплодисмент(?:ы|ами|ов)',
    Музыка: 'музык[ауиеой]+',
  },
  Техника: { Телесуфлёр: 'телесуфл[её]р(?:а|е|ом)?', Проектор: 'проектор', Монитор: 'монитор' },
}
const words = Object.entries(dictionary).flatMap(([cat, entries]) =>
  Object.entries(entries).map(([name, stem]) => ({
    item: { cat: cat as Category, name },
    pattern: new RegExp(
      '^(?:' + stem + (/^[а-яё]+$/.test(stem) ? '(?:а|я|ы|и|ов|у|е|ом|ам|ами|ах)?' : '') + ')$',
      'iu',
    ),
  })),
)
export type Hit = Item & { start: number; end: number }
export function scan(text: string): Hit[] {
  const hits: Hit[] = []
  for (const m of text.matchAll(/[\p{L}\p{N}-]+/gu)) {
    const found = words.find((w) => w.pattern.test(m[0]))
    if (found) hits.push({ ...found.item, start: m.index, end: m.index + m[0].length })
  }
  return hits
}
export function canonical(name: string, ds: Decision[]) {
  const record = ds.find((d) => d.chosen && (key(d.a) === key(name) || key(d.b) === key(name)))
  return record?.chosen || name
}
export function rendered(b: Block, p: Project) {
  const text = plain(b)
  if (b.attrs.kind !== 'cue') return text
  return (canonical(speaker(text), p.decisions) + suffixOf(text)).toUpperCase()
}
export type Found = Item & { evidence: string; manual: boolean }
const hitsByParagraph = new WeakMap<Block, Hit[]>()
function cachedHits(b: Block, text: string) {
  let hits = hitsByParagraph.get(b)
  if (!hits) {
    hits = scan(text)
    hitsByParagraph.set(b, hits)
  }
  return hits
}
// A mixed-case pair is a candidate only with corroboration from a cue or the reverse order.
function nameIndex(p: Project) {
  const cues = new Set<string>()
  const pairs = new Set<string>()
  for (const s of p.scenes)
    for (const b of s.blocks) {
      if (b.attrs.kind === 'cue') cues.add(key(speaker(plain(b))))
      if (b.attrs.kind === 'action') for (const n of mixedPairs(b)) pairs.add(key(n))
    }
  return { cues, pairs }
}
const pairCache = new WeakMap<Block, string[]>()
function mixedPairs(b: Block) {
  const stored = pairCache.get(b)
  if (stored) return stored
  const found = Array.from(
    plain(b).matchAll(
      /(?<!\p{L})(?=(\p{Lu}\p{Ll}+(?:-\p{Lu}\p{Ll}+)?\s+\p{Lu}\p{Ll}+(?:-\p{Lu}\p{Ll}+)?)(?!\p{L}))/gu,
    ),
    (m) => m[1],
  )
  pairCache.set(b, found)
  return found
}
export function breakdown(s: Scene, p: Project, names = nameIndex(p)) {
  const items = new Map<string, Found>()
  const add = (i: Item, evidence: string, manual = false) => {
    const id = itemKey(i)
    if (manual || (!s.hidden.includes(id) && !items.has(id))) items.set(id, { ...i, evidence, manual })
  }
  for (const b of s.blocks) {
    const text = plain(b)
    if (b.attrs.kind === 'cue' && speaker(text))
      add({ cat: 'Персонажи', name: canonical(speaker(text), p.decisions) }, text)
    if (b.attrs.kind === 'action' || b.attrs.kind === 'insert') {
      for (const h of cachedHits(b, text)) add({ cat: h.cat, name: h.name }, text)
      for (const n of mixedPairs(b)) {
        const reverse = key(n).split(' ').reverse().join(' ')
        if (names.cues.has(key(n)) || names.cues.has(reverse) || names.pairs.has(reverse))
          add({ cat: 'Персонажи', name: canonical(formal(n), p.decisions) }, text)
      }
      for (const m of text.matchAll(/(?<![\p{L}\d])\p{Lu}{2,}(?:[ -]\p{Lu}{2,}){0,2}(?![\p{L}\d])/gu)) {
        if (
          scan(m[0]).length ||
          /^(НАТ|ИНТ|ЗТМ|КОНЕЦ|ТИТРЫ?|СТОП|СЦЕНА|ПАУЗА|КРУПНО|ЗКТ|ВСТАВКА|ВИДЕОВСТАВКА|ПЛАН|ТВ|США|СМС|НА|ИЗ|ОН|ОНА|МЫ|ВСЕ|EXT|INT|CUT TO)$/.test(
            m[0],
          )
        )
          continue
        add({ cat: 'Персонажи', name: canonical(formal(m[0]), p.decisions) }, text)
      }
    }
  }
  for (const i of s.manual)
    add(i.cat === 'Персонажи' ? { ...i, name: canonical(i.name, p.decisions) } : i, 'Добавлено вручную', true)
  return [...items.values()]
}
export type Issue = { scene: Scene; detail: string; title: string; pair?: Decision; normalize?: boolean }
export function analyse(p: Project) {
  const names = nameIndex(p)
  const issues: Issue[] = []
  const byScene = new Map<string, Found[]>()
  const records = new Map<string, { cat: Category | 'Локации'; name: string; scenes: Scene[] }>()
  const first = new Map<string, string>()
  const numbers = new Set<string>()
  for (const scene of p.scenes) {
    const items = breakdown(scene, p, names)
    byScene.set(scene.id, items)
    const missing = [
      !scene.number && 'номер',
      scene.place === 'unknown' && 'тип площадки',
      !scene.location && 'место',
      !scene.time && 'время',
    ].filter(Boolean)
    if (missing.length)
      issues.push({ scene, title: 'Неполный заголовок', detail: 'Укажите ' + missing.join(', ') + '.' })
    else if (scene.raw && !scene.confirmed && key(scene.raw) !== key(heading(scene, p)))
      issues.push({
        scene,
        title: 'Формат заголовка',
        detail: scene.raw + ' → ' + heading(scene, p),
        normalize: true,
      })
    if (scene.number && numbers.has(key(scene.number)))
      issues.push({ scene, title: 'Повтор номера', detail: 'Номер ' + scene.number + ' уже занят.' })
    numbers.add(key(scene.number))
    if (scene.location) {
      const id = 'location|' + key(scene.location)
      if (!records.has(id)) records.set(id, { cat: 'Локации', name: scene.location, scenes: [] })
      records.get(id)!.scenes.push(scene)
    }
    for (const item of items) {
      const id = itemKey(item)
      if (!records.has(id)) {
        records.set(id, { cat: item.cat, name: item.name, scenes: [] })
        if (item.cat === 'Персонажи') {
          const parts = key(item.name).split(' ')
          if (parts.length === 2 && parts[0] !== parts[1]) {
            const signature = parts.sort().join('|')
            const a = first.get(signature)
            if (!a) first.set(signature, item.name)
            else if (
              !p.decisions.some(
                (d) => [d.a, d.b].map(key).sort().join('|') === [a, item.name].map(key).sort().join('|'),
              )
            ) {
              issues.push({
                scene,
                title: 'Возможно, это один персонаж',
                detail: a + ' / ' + item.name,
                pair: { a, b: item.name, chosen: '' },
              })
            }
          }
        }
      }
      records.get(id)!.scenes.push(scene)
    }
  }
  return { byScene, records: [...records.values()], issues }
}
export type Analysis = ReturnType<typeof analyse>
