import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, readHeading } from '../src/domain/parser.ts'
import { schema, heading, plain, para, itemKey } from '../src/domain/model.ts'
import { analyse, applyFixes, prepare, seed, scan } from '../src/domain/resources.ts'
import { screenplay, csv, rundown } from '../src/domain/export.ts'
import { dayChoices, dayMatch, dayValue, applyDay } from '../src/domain/days.ts'

const example = `СЦЕНАРНЫЙ ДЕНЬ 2
12. NT. ПОРТ — УТРО
Анна поднимает блокнот. Проходит собака.

Анна (ЗК): «Алло?»

13. ИНТ. КАЮТА — ДЕНЬ [СД 4]
Анна ищет телефон.

14. НАТ. ПОРТ НОЧЬ
У причала стоит лодка.`
test('Номер дня следует за разделом, явное исключение локально, смена времени суток не меняет день', () => {
  const p = parse(example, 'Практика')
  assert.deepEqual(
    p.scenes.map((s) => [s.storyDay, s.time, s.location]),
    [
      ['2', 'Утро', 'Порт'],
      ['4', 'День', 'Каюта'],
      ['2', 'Ночь', 'Порт'],
    ],
  )
  assert.equal(p.intro, '')
  assert.equal(p.source, example)
  assert.deepEqual(dayChoices(p.scenes), [
    ['2', 2],
    ['4', 1],
  ])
  assert.equal(p.scenes.filter((s) => dayMatch(s, '4'))[0].number, '13')
  assert.doesNotMatch(screenplay(p), /СЦЕНАРНЫЙ ДЕНЬ|СД 4/)
  assert.match(csv(analyse(p)), /"Телефон";"13";"Каюта";"День";"4"/u)
  assert.match(rundown(p), /Сценарный день/)
})
test('Метки после заголовка, новый раздел и отсутствие разметки', () => {
  const p = parse(
    'ИНТ. КАФЕ НОЧЬ\nСД 01Б\nТишина.\nНАТ. ДВОР УТРО\nСветает.\n\nДЕНЬ 6\n\nНАТ. ДВОР ДЕНЬ\nДождь.',
    'Тест',
  )
  assert.deepEqual(
    p.scenes.map((s) => s.storyDay),
    ['1Б', '', '6'],
  )
  assert.equal(plain(p.scenes[0].blocks[0]), 'Тишина.')
  assert.equal(p.scenes[0].blocks[0].attrs.line, 3)
  assert.deepEqual(
    p.scenes.filter((s) => dayMatch(s, '?')).map((s) => s.number),
    ['2'],
  )
  assert.equal(dayValue('3-4'), '')
  assert.equal(dayValue('ночь'), '')
  assert.equal(dayValue('02а'), '2А')
})
test('Разные варианты латиницы, перестановка времени и места, типографские ошибки заголовка', () => {
  for (const t of ['НТА', 'HАТ', 'НAТ', 'НАТ', 'EXT', 'NT', 'НАТУРА', 'ЕХТ']) {
    const h = readHeading('2А. ' + t + '. ВЕЧЕР — ДВОР (СД 12А)')
    assert.equal(h?.place, 'ext', t)
    assert.equal(h?.time, 'Вечер')
    assert.equal(h?.location, 'Двор')
    assert.equal(h?.storyDay, '12А')
  }
  const p = parse('[СД 4] ИТН. ДОМ НОЧЬ [СД 5]\nПусто.', 'Конфликт')
  assert.equal(p.scenes[0].storyDay, '')
  assert.equal(analyse(p).issues[0].title, 'Разные сценарные дни')
  assert.equal(applyDay(p.scenes, 0, 0, '3')[0].storyDay, '')
  assert.equal(applyDay(p.scenes, 0, 0, '3', true)[0].dayConflict, '')
})
test('Ручная разметка диапазона сохраняет уже известные дни, номера и привязки при сортировке', () => {
  const p = parse(example, 'Порт')
  const s = p.scenes[1]
  s.storyDay = ''
  const scenes = applyDay(p.scenes, 0, 1, '5')
  assert.deepEqual(
    scenes.map((x) => x.storyDay),
    ['2', '5', '2'],
  )
  assert.equal(applyDay(scenes, 1, 0, '3'), scenes)
  const next = { ...p, scenes: scenes.toReversed() }
  const found = analyse(next).records.find((r) => r.name === 'Телефон')!.scenes[0]
  assert.deepEqual([found.id, found.number, found.storyDay], [s.id, '13', '5'])
  assert.equal(s.storyDay, '')
})
test('Обозначения редактора сохраняются в копии и не меняют выдачу', () => {
  const p = parse(example, 'Порт')
  const literary = screenplay(p)
  p.notation = 'en'
  assert.equal(heading(p.scenes[0], p.notation), 'EXT. ПОРТ УТРО')
  assert.equal(heading(p.scenes[1], p.notation), 'INT. КАЮТА ДЕНЬ')
  assert.equal(screenplay(p), literary)
  assert.deepEqual(schema.parse(p), p)
  const old = JSON.parse(JSON.stringify(p))
  delete old.notation
  for (const s of old.scenes) {
    delete s.storyDay
    delete s.dayConflict
  }
  const restored = schema.parse(old)
  assert.equal(restored.scenes[1].storyDay, '')
  assert.equal(restored.notation, 'ru')
  assert.equal(restored.source, example)
})
test('Предложения даются с номером строки, массовая правка отделена от редактирования действия', () => {
  const p = parse(example, 'Порт')
  const old = structuredClone(p)
  const a = analyse(p)
  const all = a.issues.filter((i) => i.normalize || i.fix?.format)
  assert.deepEqual(
    all.map((i) => i.line),
    [2, 5, 5],
  )
  const next = { ...p, scenes: applyFixes(p.scenes, all) }
  assert.deepEqual(p, old)
  assert.deepEqual(next.scenes[0].blocks.map(plain), [
    'Анна поднимает блокнот. Проходит собака.',
    'АННА',
    '(за кадром)',
    'Алло?',
  ])
  const [issue] = analyse(next).issues
  assert.equal(issue.line, 3)
  const final = { ...next, scenes: applyFixes(next.scenes, [issue]) }
  assert.equal(analyse(final).issues.length, 0)
  assert.match(screenplay(final), /АННА поднимает/)
  assert.deepEqual(final.source, example)
  assert.deepEqual(final.scenes[1], old.scenes[1])
})
test('При смене имени и подтверждении решения данные о присутствии пересчитываются', () => {
  const p = parse(
    'ИНТ. КАФЕ УТРО\nЗдесь ЛЁША.\n\nЛЁША\nПривет!\n\nНАТ. ПАРК ДЕНЬ\nЗдесь ЛЕША.\n\nЛЕША\nПока!',
    'Два имени',
  )
  const pair = analyse(p).issues.find((i) => i.pair)!.pair!
  assert.equal(analyse(p).records.filter((r) => r.cat === 'Персонажи').length, 2)
  p.decisions = [{ ...pair, chosen: 'Лёша' }]
  assert.equal(analyse(p).records.find((r) => r.name === 'Лёша')!.scenes.length, 2)
  assert.equal(analyse(p).issues.length, 0)
  p.decisions = [pair]
  assert.equal(analyse(p).records.filter((r) => r.cat === 'Персонажи').length, 2)
  assert.equal(analyse(p).issues.length, 0)
})
test('Словарь и явные перечни ресурсов дают проверяемое основание, реплики не добавляют предметы', () => {
  const p = parse(
    `НАТ. ПОРТ ДЕНЬ
АННА в куртке, с синяком и блокнотом. Пассажиры садятся в лодку. У воды собака. Слышен гудок. Дым окутывает штатив.
Реквизит: красная подкова, старый компас
Костюмы: синяя фуражка

АННА
Принеси скрипку и телефон.`,
    'Порт',
  )
  const items = analyse(p).byScene.get(p.scenes[0].id)!
  assert.deepEqual(
    new Set(items.map((i) => i.cat)),
    new Set([
      'Персонажи',
      'Транспорт',
      'Реквизит',
      'Грим',
      'Животные',
      'Массовка',
      'Костюмы',
      'Звук',
      'Спецэффекты',
      'Техника',
    ]),
  )
  assert.equal(items.find((i) => i.name === 'старый компас')?.line, 3)
  assert.equal(items.find((i) => i.name === 'синяя фуражка')?.cat, 'Костюмы')
  assert.ok(items.every((i) => i.evidence && i.line && !i.manual))
  assert.ok(!items.some((i) => i.name === 'Телефон' || i.name === 'Реквизит'))
  assert.deepEqual(
    scan('Котлета, телефонный, лодочник, дымка.').map((i) => i.name),
    ['Котлета', 'Дымка'],
  )
  assert.deepEqual(scan('Котлован, телефонный, лодочник, дымоход.'), [])
  assert.deepEqual(scan('Иван выходит без чемодана.'), [])
  assert.deepEqual(
    scan('На столе нет телефона.').map((i) => i.name),
    ['Стол'],
  )
  assert.deepEqual(
    scan('Иван выходит с чемоданом.').map((i) => i.name),
    ['Чемодан'],
  )
  const boat = items.find((i) => i.name === 'Лодка')!
  p.scenes[0].hidden = [itemKey(boat)]
  assert.ok(!analyse(p).records.some((i) => i.name === 'Лодка'))
})
test('После исправления одной сцены перестраиваются зависимые упоминания в других сценах', () => {
  const p = parse('ИНТ. ДОМ ВЕЧЕР\nВ окне Анна.\n\nНАТ. САД НОЧЬ\nТемно.', 'Окно')
  assert.equal(
    analyse(p).records.some((r) => r.name === 'Анна'),
    false,
  )
  p.scenes[1] = {
    ...p.scenes[1],
    blocks: [para('action', 'Темно.'), para('cue', 'АННА'), para('dialogue', 'Здесь.')],
  }
  const r = analyse(p).records.find((r) => r.name === 'Анна')!
  assert.equal(r.scenes.length, 2)
  p.scenes[1] = { ...p.scenes[1], blocks: [para('action', 'Пусто.')] }
  assert.equal(
    analyse(p).records.some((r) => r.name === 'Анна'),
    false,
  )
})
test('700 сцен, повторный разбор, перенос индекса из рабочего потока, отсутствие потерянных строк', () => {
  const text = Array.from(
    { length: 700 },
    (_, i) =>
      `${i + 1}. НАТ. БЕРЕГ ДЕНЬ [СД ${1 + (i % 12)}]\n\nАННА достаёт ключ из сумки. ${'Шумит море. '.repeat(125)}\n\nАННА\nТихо!`,
  ).join('\n\n')
  const p = parse(text, 'Море')
  assert.ok(text.length > 1_000_000)
  const input = structuredClone({ project: p, facts: prepare(p) })
  seed(input.project, input.facts)
  const a = analyse(input.project)
  assert.equal(a.issues.length, 0)
  assert.equal(a.records.find((r) => r.name === 'Ключ')?.scenes.length, 700)
  assert.equal(a.records.find((r) => r.name === 'Анна')?.scenes[699].number, '700')
  assert.equal(input.project.source, text)
  const oldIndex = prepare(input.project)
  input.project.scenes[699] = { ...input.project.scenes[699], blocks: [para('action', 'Книга.')] }
  const updated = analyse(input.project)
  assert.equal(prepare(input.project)[0], oldIndex[0])
  assert.equal(updated.records.find((r) => r.name === 'Ключ')?.scenes.length, 699)
  assert.equal(updated.records.find((r) => r.name === 'Книга')?.scenes[0].number, '700')
})
test('Отсутствующий тип площадки, два времени и повтор номера требуют участия редактора', () => {
  const p = parse('ПРИЧАЛ — ВЕЧЕР\nИдёт дождь.\n\n1. НАТ, УЛИЦА ДЕНЬ / НОЧЬ\nТуман.', 'Сумерки')
  const a = analyse(p)
  assert.equal(p.scenes.length, 2)
  assert.equal(p.scenes[1].place, 'ext')
  assert.ok(a.issues.some((i) => i.title === 'Неполный заголовок'))
  assert.ok(a.issues.some((i) => i.title === 'Разное время суток'))
  assert.ok(a.issues.some((i) => i.title === 'Повтор номера'))
  assert.ok(!a.issues.some((i) => i.normalize))
  assert.equal(readHeading('Он думает — ночь'), undefined)
})
test('Титр, ремарка и дата в заголовке остаются доступны для исправления', () => {
  const p = parse(
    'ИНТ. ПОРТ 5 МАЯ ДЕНЬ\nВходит ЛЕВ.\n\nТИТР: (На следующий день)\n\nЛЕВ\n(вполголоса\nЗдесь?',
    'Свет',
  )
  const titles = analyse(p).issues.map((i) => i.title)
  assert.ok(titles.includes('Скобки вокруг титра'))
  assert.ok(titles.includes('Дата в заголовке'))
  assert.ok(titles.includes('Незакрытая ремарка'))
})
