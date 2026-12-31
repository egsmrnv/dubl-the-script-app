import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { lexiconBytes, russian } from '../src/lexicon.ts'
import { Lexicon } from '../src/domain/morphology.ts'
import { catalogue, phrases } from '../src/domain/catalogue.ts'
import { scan, nounOptions, sceneNouns } from '../src/domain/dictionary.ts'
import { para } from '../src/domain/model.ts'
import { parse } from '../src/domain/parser.ts'
import { analyse } from '../src/domain/resources.ts'

const names = (s: string) => scan(s).map((h) => h.name)
test('Индекс совпадает с манифестом, копия рабочего потока независима', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../public/lexicon/manifest.json', import.meta.url), 'utf8'),
  )
  assert.equal(manifest.sourceAnalyses, 5140211)
  assert.equal(manifest.sourceLexemes, 391778)
  assert.equal(manifest.spellings, 3064812)
  assert.equal(russian.words, manifest.spellings)
  assert.equal(lexiconBytes.byteLength, manifest.bytes)
  assert.equal(createHash('sha256').update(new Uint8Array(lexiconBytes)).digest('hex'), manifest.sha256)
  const worker = new Lexicon(structuredClone(lexiconBytes))
  assert.deepEqual(worker.lookup('космонавтами'), russian.lookup('космонавтами'))
  assert.throws(() => new Lexicon(new ArrayBuffer(20)))
  assert.throws(() => new Lexicon(lexiconBytes.slice(0, 1024)))
})
test('Одно написание может иметь несколько разборов. Сохраняются части речи и имена', () => {
  const cases = [
    ['стали', 'сталь', 'NOUN'],
    ['стали', 'стать', 'VERB'],
    ['рассмеялась', 'рассмеяться', 'VERB'],
    ['съемочными', 'съёмочный', 'ADJF'],
    ['быстро', 'быстро', 'ADVB'],
    ['ближе', 'близкий', 'COMP'],
    ['плоскогубцами', 'плоскогубцы', 'NOUN'],
    ['ДЕТЬМИ', 'ребёнок', 'NOUN'],
    ['самоле\u0308тами', 'самолёт', 'NOUN'],
    ['подоконниками', 'подоконник', 'NOUN'],
    ['акселерометрами', 'акселерометр', 'NOUN'],
  ]
  for (const [word, lemma, pos] of cases)
    assert.ok(
      russian.lookup(word).some((r) => r.lemma === lemma && r.pos === pos),
      word,
    )
  assert.ok(russian.lookup('ЕГОРОМ').some((r) => r.proper && r.animate))
  assert.deepEqual(russian.lookup('ззз999яя'), [])
  assert.deepEqual(russian.lookup('е'.repeat(5000)), [])
})
test('Все позиции каталога достижимы, у каждой леммы и каждого сочетания одна категория', () => {
  const keys = new Set<string>(),
    labels = new Set<string>()
  for (const [cat, terms] of Object.entries(catalogue))
    for (const term of terms.trim().split(/\s+/)) {
      const [lemma, label = lemma] = term.split(':')
      const key = lemma.replaceAll('ё', 'е')
      assert.ok(!keys.has(key), term)
      keys.add(key)
      labels.add(cat + '|' + label)
      const context = label === 'берет' ? 'красный ' : label === 'жгут' ? 'медицинский ' : ''
      const [hit] = scan(context + label)
      assert.equal(hit?.name.toLowerCase(), label, term)
      assert.equal(hit.cat, cat, term)
    }
  assert.equal(keys.size, 1868)
  for (const [cat, name, first, last] of phrases) {
    const key = (first + ' ' + last).replaceAll('ё', 'е')
    assert.ok(!keys.has(key), key)
    keys.add(key)
    labels.add(cat + '|' + name.toLowerCase())
    assert.deepEqual(
      scan(name).map(({ cat, name }) => [cat, name]),
      [[cat, name]],
      name,
    )
  }
  assert.equal(phrases.length, 62)
  assert.equal(labels.size, 1919)
})
test('Сложные формы, исключения и отбор массовки по числу', () => {
  assert.deepEqual(names('Рядом с ружьями, плоскогубцами, дрелями, шуруповертами и пауэрбанками.'), [
    'Ружьё',
    'Плоскогубцы',
    'Дрель',
    'Шуруповёрт',
    'Пауэрбанк',
  ])
  assert.deepEqual(names('На электросамокатах, в перчатках, кроссовках и пальто.'), [
    'Электросамокат',
    'Перчатки',
    'Кроссовки',
    'Пальто',
  ])
  assert.deepEqual(names('С детьми, пассажирами и прохожими. Котятами и щенками.'), [
    'Дети',
    'Пассажиры',
    'Прохожие',
    'Котёнок',
    'Щенок',
  ])
  assert.deepEqual(names('Девочка, пассажир, ребёнок и зритель.'), [])
  assert.deepEqual(names('В толпе зрителей. На улице дождь. Вдали раскаты грома.'), [
    'Толпа',
    'Зрители',
    'Дождь',
    'Гром',
  ])
})
test('Целые слова и точные границы составных ресурсов в исходном UTF-16', () => {
  const text = '🎬 С разводными  ключами, сим‑картой и самоле\u0308том. У машины скорой помощи.'
  const found = scan(text)
  assert.deepEqual(
    found.map((h) => text.slice(h.start, h.end)),
    ['разводными  ключами', 'сим‑картой', 'самоле\u0308том', 'машины скорой помощи'],
  )
  assert.deepEqual(
    found.map((h) => h.name),
    ['Разводной ключ', 'Сим-карта', 'Самолёт', 'Скорая помощь'],
  )
  assert.deepEqual(names('Стиральные машины и дымовые машины. Пожарная, машина.'), [
    'Стиральная машина',
    'Дымовая машина',
    'Машина',
  ])
  assert.deepEqual(names('Контртелефон, котёлокXYZ, телефонный, телефон-невидимка, 3телефон, 猫кот.'), [])
})
test('Служебные слова, омонимы и единицы времени', () => {
  assert.deepEqual(names('Они стали ждать. Он берет паспорт. Она берёт телефон.'), ['Паспорт', 'Телефон'])
  assert.deepEqual(names('Он надевает берет. Тиканье часов и звук шагов. Она поправляет очки.'), [
    'Берет',
    'Тиканье',
    'Часы',
    'Шаги',
    'Очки',
  ])
  assert.deepEqual(names('Ждали пять часов, думали часами, прошли 20 шагов. Надежда и тишина.'), [])
  assert.deepEqual(names('У наручных часов разбит циферблат. Заработал сто очков.'), ['Часы'])
})
test('Слова вне категорий доступны вручную, без изменений исходника и реплик', () => {
  const blocks = [
    para('action', 'АННА рядом с теодолитами и плоскогубцами. Теодолит.'),
    para('dialogue', 'Достань акселерометр!'),
    para('insert', 'Кардиостимулятор.'),
  ]
  const original = structuredClone(blocks)
  assert.deepEqual(sceneNouns(blocks, [{ cat: 'Реквизит', name: 'Кардиостимулятор' }]), [
    { name: 'Теодолит', form: 'теодолитами' },
  ])
  assert.deepEqual(nounOptions('синхрофазотронами'), ['Синхрофазотрон'])
  assert.deepEqual(nounOptions('Егором'), [])
  assert.deepEqual(nounOptions('очки'), [])
  assert.deepEqual(blocks, original)
})
test('Одинаковые абзацы имеют собственные основания. Явная категория и реплики остаются авторскими', () => {
  const source =
    '1. ИНТ. ЦЕХ ДЕНЬ\nАННА с плоскогубцами.\nОна берёт плоскогубцы.\n\nАННА\nПринеси скрипку!\n\n2. НАТ. ДВОР НОЧЬ\nАННА с плоскогубцами.\nДругое: красные плоскогубцы'
  const p = parse(source, 'Съёмка')
  const data = analyse(p)
  assert.deepEqual(
    data.records.find((r) => r.name === 'Плоскогубцы')?.scenes.map((s) => s.number),
    ['1', '2'],
  )
  assert.deepEqual(
    p.scenes.map((s) => data.byScene.get(s.id)?.find((i) => i.name === 'Плоскогубцы')?.line),
    [2, 9],
  )
  assert.ok(!data.records.some((r) => r.name === 'Скрипка'))
  assert.ok(data.records.some((r) => r.name === 'красные плоскогубцы' && r.cat === 'Другое'))
  assert.equal(p.source, source)
})

test('Повторные расчёты учитывают новую нумерацию, перестановку, заголовок и исключения', () => {
  const p = parse('1. ИНТ. ДОМ ДЕНЬ\nНа столе книга.\n\n2. НАТ. САД ВЕЧЕР\nЦветы.', 'Проверка')
  const [a, b] = p.scenes
  const read = () => analyse(p)
  assert.equal(read().issues.length, 0)
  b.number = '1'
  b.location = 'Лес'
  b.time = ''
  a.hidden = ['Реквизит|книга']
  assert.ok(read().issues.some((i) => i.title === 'Неполный заголовок' && i.scene === b))
  assert.ok(read().records.some((i) => i.name === 'Лес'))
  assert.ok(!read().records.some((i) => i.name === 'Книга'))
  assert.equal(read().issues.find((i) => i.title === 'Повтор номера')?.scene, b)
  a.hidden = []
  p.scenes = [b, a]
  assert.equal(read().issues.find((i) => i.title === 'Повтор номера')?.scene, a)
  assert.ok(read().records.some((i) => i.name === 'Книга'))
})
