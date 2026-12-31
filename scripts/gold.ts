import { readFileSync } from 'node:fs'
import { parse } from '../src/domain/parser.ts'
import { analyse } from '../src/domain/resources.ts'

type Resource = { cat: string; name: string }
type GoldScene = {
  number: string
  place: string
  location: string
  time: string
  storyDay: string
  dayConflict?: boolean
  resources: Resource[]
}
type GoldCase = {
  id: string
  title: string
  source: string
  scenes: GoldScene[]
  issues: { scene: string; title: string }[]
}

const gold = JSON.parse(readFileSync(new URL('../gold/labels.json', import.meta.url), 'utf8')) as {
  cases: GoldCase[]
}

const key = (r: Resource) => r.cat + '|' + r.name
const issueKey = (i: { scene: string; title: string }) => i.scene + '|' + i.title

function tally(expected: string[], actual: string[]) {
  const left = new Map<string, number>()
  for (const item of expected) left.set(item, (left.get(item) || 0) + 1)
  const extra: string[] = []
  let hit = 0
  for (const item of actual) {
    const n = left.get(item) || 0
    if (n) {
      left.set(item, n - 1)
      hit++
    } else extra.push(item)
  }
  const miss = [...left.entries()].flatMap(([item, n]) => Array.from({ length: n }, () => item))
  return { hit, miss, extra, expected: expected.length, actual: actual.length }
}

const report = {
  cases: 0,
  scenes: { hit: 0, miss: 0, extra: 0 },
  resources: { hit: 0, miss: [] as string[], extra: [] as string[] },
  issues: { hit: 0, miss: [] as string[], extra: [] as string[] },
  fields: [] as string[],
}

for (const item of gold.cases) {
  const source = readFileSync(new URL('../' + item.source, import.meta.url), 'utf8')
  const project = parse(source, item.title)
  const analysis = analyse(project)
  report.cases++
  if (project.scenes.length !== item.scenes.length) {
    report.fields.push(
      item.id + ': сцен ' + project.scenes.length + ', в эталоне ' + item.scenes.length,
    )
  }
  const n = Math.min(project.scenes.length, item.scenes.length)
  for (let i = 0; i < n; i++) {
    const got = project.scenes[i]
    const want = item.scenes[i]
    const prefix = item.id + '/' + want.number
    for (const field of ['number', 'place', 'location', 'time', 'storyDay'] as const) {
      if (got[field] !== want[field])
        report.fields.push(prefix + ': ' + field + ' «' + got[field] + '», ожидалось «' + want[field] + '»')
    }
    if (!!got.dayConflict !== !!want.dayConflict)
      report.fields.push(prefix + ': конфликт дней ' + (got.dayConflict || 'нет'))
    const actual = [
      ...(got.location ? [{ cat: 'Локации', name: got.location }] : []),
      ...(analysis.byScene.get(got.id) || []).map((r) => ({ cat: r.cat, name: r.name })),
    ]
    const cmp = tally(want.resources.map(key), actual.map(key))
    report.resources.hit += cmp.hit
    report.resources.miss.push(...cmp.miss.map((x) => prefix + ' ' + x))
    report.resources.extra.push(...cmp.extra.map((x) => prefix + ' ' + x))
  }
  report.scenes.hit += n
  report.scenes.miss += Math.max(0, item.scenes.length - project.scenes.length)
  report.scenes.extra += Math.max(0, project.scenes.length - item.scenes.length)
  const issues = tally(
    item.issues.map(issueKey),
    analysis.issues.map((i) => issueKey({ scene: i.scene.number, title: i.title })),
  )
  report.issues.hit += issues.hit
  report.issues.miss.push(...issues.miss.map((x) => item.id + ' ' + x))
  report.issues.extra.push(...issues.extra.map((x) => item.id + ' ' + x))
}

const resourceExpected = report.resources.hit + report.resources.miss.length
const issueExpected = report.issues.hit + report.issues.miss.length
console.log('Эталон: ' + report.cases + ' синтетических случаев')
console.log(
  'Сцены: совпало ' +
    report.scenes.hit +
    ', пропущено ' +
    report.scenes.miss +
    ', лишних ' +
    report.scenes.extra,
)
console.log(
  'Поля сцен: расхождений ' + report.fields.length + (report.fields.length ? '\n- ' + report.fields.join('\n- ') : ''),
)
console.log(
  'Ресурсы: найдено ' +
    report.resources.hit +
    ' из ' +
    resourceExpected +
    ', лишних ' +
    report.resources.extra.length,
)
if (report.resources.miss.length) console.log('Пропуски ресурсов:\n- ' + report.resources.miss.join('\n- '))
if (report.resources.extra.length) console.log('Лишние ресурсы:\n- ' + report.resources.extra.join('\n- '))
console.log(
  'Замечания: найдено ' +
    report.issues.hit +
    ' из ' +
    issueExpected +
    ', лишних ' +
    report.issues.extra.length,
)
if (report.issues.miss.length) console.log('Пропуски замечаний:\n- ' + report.issues.miss.join('\n- '))
if (report.issues.extra.length) console.log('Лишние замечания:\n- ' + report.issues.extra.join('\n- '))

const failed =
  report.scenes.miss +
  report.scenes.extra +
  report.fields.length +
  report.resources.miss.length +
  report.resources.extra.length +
  report.issues.miss.length +
  report.issues.extra.length
if (failed) process.exitCode = 1
