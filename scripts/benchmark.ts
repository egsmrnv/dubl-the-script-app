import { parse } from '../src/domain/parser.ts'
import { analyse } from '../src/domain/resources.ts'
import { para } from '../src/domain/model.ts'
import { performance } from 'node:perf_hooks'
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
const count = Number(process.argv[2] || 700)
const segment = `Вдоль пустой платформы медленно движется поезд. Анна открывает чемодан, достаёт паспорт и записывает номер в блокнот. На дальнем конце перрона появляется собака.

АННА
(вполголоса)
Смотри, там кто-то оставил вещи. Может, стоит подождать?

ЕГОР СМИРНОВ
Видишь свет в окне? Там ещё работает касса. Спросим у них.

Ветер срывает с крыши старую газету. Слышен гром. Егор кладёт телефон в карман куртки. За окном проезжает автобус.`
const varied = process.argv.includes('--varied')
const descriptions = ['пустой', 'заснеженной', 'мокрой', 'тихой', 'открытой', 'новой', 'узкой', 'знакомой']
const actions = ['открывает', 'поднимает', 'ставит', 'проверяет', 'закрывает', 'роняет', 'берёт', 'достаёт']
const subjects = ['Анна', 'Соседка', 'Девушка', 'Тётушка', 'Гостья', 'Попутчица', 'Подруга', 'Старушка']
const objects = ['газету', 'квитанцию', 'этикетку', 'записку', 'афишу', 'открытку', 'упаковку', 'листовку']
function passage(n: number) {
  if (!varied) return segment
  return segment
    .replace('Вдоль пустой платформы', 'Вдоль ' + descriptions[n % 8] + ' платформы №' + (n + 1))
    .replace('Анна открывает', subjects[Math.floor(n / 8) % 8] + ' ' + actions[Math.floor(n / 64) % 8])
    .replace('старую газету', 'старую ' + objects[n % 8] + ' с цифрой ' + (n + 1))
}
const source = Array.from(
  { length: count },
  (_, i) => `${i + 1}. ${i % 3 === 0 ? 'EXT.' : 'НАТ.'} СТАНЦИЯ ${(i % 67) + 1} — УТРО

АННА и ЕГОР СМИРНОВ идут к остановке. У ограды стоит велосипед.

${Array.from({ length: 4 }, (_, j) => passage(i * 4 + j)).join('\n\n')}`,
).join('\n\n')
const path = process.argv.slice(3).find((arg) => !arg.startsWith('--'))
if (path) writeFileSync(path, source)
function run() {
  const start = performance.now()
  const project = parse(source, 'Большой проект')
  const split = performance.now()
  const data = analyse(project)
  const ready = performance.now()
  assert.equal(project.scenes.length, count)
  assert.equal(data.records.find((r) => r.name === 'Чемодан')?.scenes.length, count)
  assert.equal(data.records.find((r) => r.name === 'Анна')?.scenes.length, count)
  const times = []
  for (let i = 0; i < 30; i++) {
    const at = Math.floor(project.scenes.length / 2)
    const old = project.scenes[at]
    project.scenes[at] = {
      ...old,
      blocks: [...old.blocks.slice(0, -1), para('action', 'У окна лежит зонт. ' + i)],
    }
    const start = performance.now()
    const updated = analyse(project)
    times.push(performance.now() - start)
    assert.equal(updated.records.find((r) => r.name === 'Зонт')?.scenes[0].id, old.id)
  }
  times.sort((a, b) => a - b)
  return {
    varied,
    scenes: count,
    chars: source.length,
    blocks: project.scenes.reduce((n, s) => n + s.blocks.length, 0),
    issues: data.issues.length,
    links: data.records.reduce((n, r) => n + r.scenes.length, 0),
    parseMs: Math.round(split - start),
    analysisMs: Math.round(ready - split),
    totalMs: Math.round(ready - start),
    editMedianMs: +times[15].toFixed(1),
    editP95Ms: +times[28].toFixed(1),
  }
}
console.log(JSON.stringify(run()))
