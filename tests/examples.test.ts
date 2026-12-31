import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { parse } from '../src/domain/parser.ts'
import { analyse } from '../src/domain/resources.ts'
import { rundown, screenplay } from '../src/domain/export.ts'

function example(name: string) {
  return parse(readFileSync(new URL('../examples/' + name + '.txt', import.meta.url), 'utf8'), name)
}

test('Образец кино — проверка представлений и единое имя после решения', () => {
  const project = example('film')
  const result = analyse(project)
  assert.equal(project.scenes.length, 3)
  assert.equal(result.issues.filter((i) => !i.body).length, 3)
  assert.equal(result.issues.filter((i) => i.body && !i.fix?.format).length, 2)
  assert.equal(result.issues.filter((i) => i.fix?.format).length, 1)
  assert.ok(
    result.records.some((r) => r.name === 'Лодка' && r.cat === 'Транспорт' && r.scenes[0].number === '12А'),
  )
  assert.equal(result.issues.filter((i) => i.normalize).length, 1)
  assert.equal(project.scenes[2].time, '')
  const pair = result.issues.find((i) => i.pair)!.pair!
  project.decisions.push({ ...pair, chosen: pair.a })
  assert.match(screenplay(project), /ЕГОР СМИРНОВ\n\(за кадром\)/)
  assert.deepEqual(
    result.records.filter((r) => r.name === 'Стол').map((r) => r.scenes[0].number),
    ['13'],
  )
  assert.equal(analyse(project).records.length, 9)
})

test('Образец ТВ — служебные подписи не становятся персонажами', () => {
  const project = example('tv')
  assert.equal(project.scenes.length, 3)
  const { records } = analyse(project)
  assert.deepEqual(
    records.filter((r) => r.cat === 'Персонажи').map((r) => r.name),
    ['Ведущая'],
  )
  assert.ok(records.some((r) => r.name === 'Автобус'))
  assert.match(rundown(project), /ЗКТ: Первая смена/)
})
