import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '../src/domain/parser.ts'
import { analyse } from '../src/domain/resources.ts'
import { matchPlanRow, planRows, planSummary, speakingCast, statsSeries, timeBand } from '../src/domain/plan.ts'
import { planCsv } from '../src/domain/export.ts'
import { demo } from '../src/domain/demo.ts'

test('Смена суток берётся только из указанного времени заголовка', () => {
  assert.equal(timeBand('Утро'), 'day')
  assert.equal(timeBand('День'), 'day')
  assert.equal(timeBand('Вечер'), 'night')
  assert.equal(timeBand('Ночь'), 'night')
  assert.equal(timeBand(''), 'unknown')
  assert.equal(timeBand('21:40'), 'unknown')
})

test('Говорящие считаются по подписям реплик, а не по упоминанию в действии', () => {
  const p = parse(
    `1. НАТ. ДВОР — ДЕНЬ
АННА и ИВАН стоят у калитки. ПЁТР молчит.

АННА
Пора.

ИВАН
Идём.
`,
    'Двор',
  )
  assert.deepEqual(speakingCast(p.scenes[0], p.decisions), ['Анна', 'Иван'])
})

test('План считает дневные и ночные сцены и цех каскадёров', () => {
  const p = parse(
    `1. НАТ. КРЫША — НОЧЬ
КАСКАДЁРЫ готовят трюк. Постановщик трюков проверяет страховку.

АННА
Прыгай.

2. ИНТ. ДОМ — УТРО
На столе ключ.
`,
    'Трюк',
  )
  const data = analyse(p)
  const rows = planRows(p, data)
  const summary = planSummary(rows)
  assert.equal(summary.scenes, 2)
  assert.equal(summary.night, 1)
  assert.equal(summary.day, 1)
  assert.equal(summary.speakers.find((item) => item.key === '1')?.count, 1)
  assert.equal(summary.silent, 1)
  assert.ok(rows[0].stunts.length)
  assert.equal(summary.stunts, 1)
  assert.ok(rows[0].departments.includes('Каскадёры'))
  assert.equal(summary.departments.find((item) => item.key === 'Каскадёры')?.count, 1)
  assert.match(planCsv(p, data), /Каскадёры/)
  assert.match(planCsv(p, data), /Цеха/)
})

test('Демо-проект даёт план без выдуманного времени', () => {
  const p = demo()
  const summary = planSummary(planRows(p, analyse(p)))
  assert.equal(summary.scenes, 8)
  assert.equal(summary.day + summary.night + summary.unknownTime, 8)
  assert.equal(summary.unknownTime, 0)
})

test('Статистика собирает ряды для диаграмм и отбирает сцены фильтром', () => {
  const p = demo()
  const rows = planRows(p, analyse(p))
  const series = statsSeries(rows)
  assert.equal(series.bands.find((item) => item.key === 'day')?.count, 5)
  assert.equal(series.bands.find((item) => item.key === 'night')?.count, 3)
  assert.equal(series.bands.find((item) => item.key === 'unknown'), undefined)
  assert.equal(series.stunts.find((item) => item.key === '0')?.count, 8)
  assert.equal(series.locations.length, 8)
  assert.equal(series.days[0]?.label, 'День 1')
  assert.equal(series.sequence.length, 8)
  assert.equal(rows.filter((row) => matchPlanRow(row, { band: 'night', cat: 'Транспорт' })).length, 1)
  assert.equal(rows.filter((row) => matchPlanRow(row, { location: 'Перрон' })).length, 1)
  assert.equal(rows.filter((row) => matchPlanRow(row, { stunts: '0' })).length, 8)
})
