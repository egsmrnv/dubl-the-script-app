import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, readHeading, readBlocks } from '../src/domain/parser.ts'
import { schema, heading, plain, itemKey } from '../src/domain/model.ts'
import { analyse, scan } from '../src/domain/resources.ts'
import { demo } from '../src/domain/demo.ts'
import { screenplay, csv } from '../src/domain/export.ts'

for (const tag of ['НАТ', 'нат.', 'НАТУРА', 'НТ', 'NT', 'nt.', 'EXT.', 'ЭКСТ.']) {
  test('Натура ' + tag, () => {
    const p = parse('12А. ' + tag + ' САНКТ-ПЕТЕРБУРГ – УТРО\r\nВид на канал.', 'Фильм')
    assert.equal(heading(p.scenes[0]), 'НАТ. САНКТ-ПЕТЕРБУРГ УТРО')
    assert.equal(p.scenes[0].number, '12А')
    assert.match(screenplay(p), /^НАТ\. САНКТ-ПЕТЕРБУРГ УТРО/)
  })
}
test('Разделители, номера, смешанный план, локация с дефисом', () => {
  assert.equal(readHeading('INT./EXT. МАШИНА. ДЕНЬ')?.place, 'both')
  assert.equal(readHeading('СЦЕНА 1-2. ИНТ. ДОМ — НОЧЬ')?.number, '1-2')
  assert.equal(readHeading('EXT. PARK - DAY #17B#')?.number, '17B')
  assert.equal(readHeading('ИНТЕРЕСНО, КУДА?'), undefined)
  assert.equal(readHeading('Наташа подходит к окну.'), undefined)
  assert.equal(readHeading('1. Пример списка'), undefined)
})
test('Имена и решение о слиянии, без автоматической потери текста', () => {
  const src =
    'НАТ. САД — ДЕНЬ\nЕгор Смирнов\n(тихо)\nПривет!\n\nИНТ. ДОМ — НОЧЬ\nСмирнов Егор (ЗК): До связи.'
  const p = parse(src, 'Проба')
  const pair = analyse(p).issues.find((i) => i.pair)!.pair!
  assert.equal(analyse(p).records.filter((r) => r.cat === 'Персонажи').length, 2)
  p.decisions = [pair]
  assert.equal(analyse(p).records.filter((r) => r.cat === 'Персонажи').length, 2)
  p.decisions = [{ ...pair, chosen: pair.a }]
  assert.equal(analyse(p).records.find((r) => r.cat === 'Персонажи')!.scenes.length, 2)
  assert.match(screenplay(p), /ЕГОР СМИРНОВ\n\(за кадром\)\nДо связи\./)
  assert.equal(p.source, src)
  assert.equal(plain(p.scenes[1].blocks[0]), 'Смирнов Егор (ЗК)')
})
test('Вступление, неподписанный текст и неоднозначный заголовок', () => {
  const p = parse('Студия\n\n1. НАТ. ПАРК\nТуман.', 'Тест')
  assert.equal(p.intro, 'Студия\n')
  assert.equal(analyse(p).issues.length, 1)
  assert.equal(plain(parse('Произвольный текст', 'Тест').scenes[0].blocks[0]), 'Произвольный текст')
})
test('Реквизит с окончаниями, удаление и отсутствие дублей', () => {
  assert.deepEqual(
    scan('Чемоданом задел билет, безбилетный.').map((i) => i.name),
    ['Чемодан', 'Билет'],
  )
  const p = demo(),
    s = p.scenes[2]
  const result = analyse(p)
  assert.equal(result.issues.length, 2)
  assert.equal(result.byScene.get(s.id)?.length, 5)
  s.hidden = [itemKey({ cat: 'Реквизит', name: 'Билет' })]
  assert.equal(analyse(p).byScene.get(s.id)?.length, 4)
  s.manual = [{ cat: 'Реквизит', name: 'Билет' }]
  assert.equal(analyse(p).byScene.get(s.id)?.length, 5)
})
test('ТВ и ремарки', () => {
  assert.deepEqual(
    readBlocks([
      'ТИТР: Здесь',
      'ЗКТ: Дорога',
      'ВСТАВКА: поезд',
      'ВЕДУЩИЙ',
      '(в камеру)',
      'Добрый вечер.',
    ]).map((b) => b.attrs.kind),
    ['caption', 'voice', 'insert', 'cue', 'aside', 'dialogue'],
  )
})
test('Отключённая категория убирает автоматические находки и сохраняет ручные', () => {
  const p = demo()
  const before = analyse(p)
  assert.ok(before.records.some((item) => item.cat === 'Транспорт'))
  p.scanCats = p.scanCats.filter((cat) => cat !== 'Транспорт')
  const hidden = analyse(p)
  assert.ok(!hidden.records.some((item) => item.cat === 'Транспорт' && item.scenes.length))
  assert.ok(hidden.records.some((item) => item.cat === 'Реквизит'))
  p.scenes[2].manual = [{ cat: 'Транспорт', name: 'Запасной автобус' }]
  assert.ok(analyse(p).records.some((item) => item.name === 'Запасной автобус'))
  p.scanCats = [...p.scanCats, 'Транспорт']
  assert.ok(analyse(p).records.some((item) => item.cat === 'Транспорт' && item.name !== 'Запасной автобус'))
  const old = JSON.parse(JSON.stringify(demo()))
  delete old.scanCats
  assert.deepEqual(schema.parse(old).scanCats, schema.parse(demo()).scanCats)
})

test('Сериализация, номера, защита CSV', () => {
  const p = demo()
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(p))), p)
  assert.equal(schema.safeParse({ ...p, scenes: [] }).success, false)
  p.scenes[1].number = '1'
  assert.ok(analyse(p).issues.some((i) => i.title === 'Повтор номера'))
  p.scenes[0].manual = [{ cat: 'Реквизит', name: '=1+"2"' }]
  assert.ok(csv(analyse(p)).includes('\'=1+""2""'))
})

test('Перестановка ФИО в тексте действия требует решения', () => {
  const p = parse(
    'НАТ. МОСТ — ДЕНЬ\nЕгор Смирнов садится в такси.\n\nИНТ. КАФЕ — ДЕНЬ\nВходит Смирнов Егор.',
    'Варианты',
  )
  assert.equal(analyse(p).issues.filter((i) => i.pair).length, 1)
  const other = parse('НАТ. МОСТ — ДЕНЬ\nЮрий Смирнов: Слышишь?\nЕгор Смирнов: Нет.', 'Разные')
  assert.equal(analyse(other).issues.filter((i) => i.pair).length, 0)
})
test('Пустой абзац после имени и двоеточие', () => {
  assert.deepEqual(
    readBlocks(['АННА', '', 'Стой!', '', 'ЕГОР СМИРНОВ:', 'Жди.']).map((b) => b.attrs.kind),
    ['cue', 'dialogue', 'cue', 'dialogue'],
  )
})
test('Отсутствие длительности останавливает расчёт точек выхода', async () => {
  const { rundown } = await import('../src/domain/export.ts')
  const p = demo()
  p.scenes[0].duration = 65
  const rows = rundown(p).split('\r\n')
  assert.ok(rows[1].startsWith('"1";"00:00";"01:05"'))
  assert.ok(rows[2].startsWith('"2";"01:05";""'))
  assert.ok(rows[3].startsWith('"3";"";""'))
})
