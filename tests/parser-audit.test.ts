import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, readHeading, readBlocks } from '../src/domain/parser.ts'
import { heading, plain } from '../src/domain/model.ts'
import { analyse, scan } from '../src/domain/resources.ts'
import { screenplay } from '../src/domain/export.ts'

test('Смешение букв в коротком коде натуры открывает сцену', () => {
  for (const tag of ['НT', 'NТ', 'HT', 'NT', 'НТ']) {
    const h = readHeading('1. ' + tag + '. ПРИЧАЛ — УТРО')
    assert.equal(h?.place, 'ext', tag)
    assert.equal(h?.location, 'Причал', tag)
    assert.equal(h?.time, 'Утро', tag)
  }
  const p = parse('НT. ДВОР — ДЕНЬ\nУ калитки стоит велосипед.', 'Смешение')
  assert.equal(p.scenes.length, 1)
  assert.equal(p.scenes[0].place, 'ext')
  assert.equal(heading(p.scenes[0]), 'НАТ. ДВОР ДЕНЬ')
  assert.equal(p.source, 'НT. ДВОР — ДЕНЬ\nУ калитки стоит велосипед.')
})

test('Смешение букв INT и EXT сохраняет тип площадки', () => {
  assert.equal(readHeading('INТ. ДОМ — НОЧЬ')?.place, 'int')
  assert.equal(readHeading('EXТ. ДВОР — ДЕНЬ')?.place, 'ext')
  assert.equal(readHeading('EХT. ДВОР — ДЕНЬ')?.place, 'ext')
})

test('Номер и прописное место без времени открывают сцену', () => {
  const h = readHeading('1. КАБИНЕТ')
  assert.equal(h?.number, '1')
  assert.equal(h?.place, 'unknown')
  assert.equal(h?.location, 'Кабинет')
  assert.equal(h?.time, '')
  const p = parse('1. КАБИНЕТ\nНа столе лежит ключ.\n\n2. КОРИДОР\nПусто.', 'Кабинет')
  assert.deepEqual(
    p.scenes.map((s) => [s.number, s.location, s.time]),
    [
      ['1', 'Кабинет', ''],
      ['2', 'Коридор', ''],
    ],
  )
  assert.equal(readHeading('1. Пример списка'), undefined)
  assert.equal(readHeading('1.'), undefined)
})

test('Подпись СЦЕНА с номером без площадки не открывает пустую сцену', () => {
  const p = parse('СЦЕНА 1\nНАТ. ПАРК — ДЕНЬ\nТишина.', 'Метка')
  assert.equal(p.scenes.length, 1)
  assert.equal(p.scenes[0].location, 'Парк')
  assert.match(p.intro, /СЦЕНА 1/)
})

test('Метка дня после действия не становится персонажем', () => {
  const source = 'НАТ. ПАРК — ДЕНЬ\nТишина.\nСД 4\nЕщё тишина.'
  const p = parse(source, 'День')
  assert.equal(p.scenes[0].storyDay, '')
  assert.deepEqual(
    p.scenes[0].blocks.map((b) => [b.attrs.kind, plain(b)]),
    [
      ['action', 'Тишина.'],
      ['action', 'СД 4'],
      ['action', 'Ещё тишина.'],
    ],
  )
  assert.ok(!analyse(p).records.some((r) => r.cat === 'Персонажи'))
  assert.deepEqual(
    readBlocks(['Тишина.', 'ДЕНЬ 3', 'Ещё.']).map((b) => b.attrs.kind),
    ['action', 'action', 'action'],
  )
  assert.equal(p.source, source)
})

test('Отрицание снимает предмет после определения и в однородном ряду', () => {
  assert.deepEqual(scan('Иван выходит без чемодана.'), [])
  assert.deepEqual(scan('Иван выходит без красного чемодана.'), [])
  assert.deepEqual(
    scan('На столе нет большого телефона.').map((i) => i.name),
    ['Стол'],
  )
  assert.deepEqual(scan('Иван без чемодана и телефона.'), [])
  assert.deepEqual(
    scan('Иван выходит не без чемодана.').map((i) => i.name),
    ['Чемодан'],
  )
  assert.deepEqual(
    scan('Нет, чемодан здесь.').map((i) => i.name),
    ['Чемодан'],
  )
  const p = parse('НАТ. ДВОР — УТРО\nИВАН выходит без красного чемодана.', 'Двор')
  assert.ok(!analyse(p).records.some((r) => r.name === 'Чемодан'))
  assert.ok(analyse(p).byScene.get(p.scenes[0].id)?.every((i) => i.evidence && i.line))
})

test('Наречие «потом» не даёт грим, форма «пота» остаётся', () => {
  assert.deepEqual(scan('Потом он уходит.'), [])
  assert.deepEqual(
    scan('Чемодан у двери. Потом берёт чемодан.').map((i) => i.name),
    ['Чемодан', 'Чемодан'],
  )
  assert.deepEqual(
    scan('На лбу капли пота.').map((i) => i.name),
    ['Пот'],
  )
})

test('Решение об имени не меняет прозу, исходник и номер сцены', () => {
  const source = 'НАТ. САД — ДЕНЬ\nЕгор Смирнов подходит.\n\nИНТ. ДОМ — НОЧЬ\nСмирнов Егор входит.'
  const p = parse(source, 'Имена')
  const ids = p.scenes.map((s) => s.id)
  const pair = analyse(p).issues.find((i) => i.pair)!.pair!
  p.decisions = [{ ...pair, chosen: pair.a }]
  const named = analyse(p).records.find((r) => r.cat === 'Персонажи')!
  assert.equal(named.scenes.length, 2)
  assert.equal(plain(p.scenes[0].blocks[0]), 'Егор Смирнов подходит.')
  assert.equal(plain(p.scenes[1].blocks[0]), 'Смирнов Егор входит.')
  assert.equal(p.source, source)
  assert.match(screenplay(p), /Егор Смирнов подходит/)
  assert.match(screenplay(p), /Смирнов Егор входит/)
  p.scenes.reverse()
  assert.deepEqual(
    p.scenes.map((s) => s.number),
    ['2', '1'],
  )
  assert.deepEqual(
    p.scenes.map((s) => s.id),
    ids.toReversed(),
  )
  assert.equal(p.scenes[0].duration, 0)
})
