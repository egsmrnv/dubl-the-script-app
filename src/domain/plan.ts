import { cats, places, plain, type Category, type Project, type Scene } from './model.ts'
import { speaker } from './parser.ts'
import { canonical, type Analysis } from './resources.ts'

export type TimeBand = 'day' | 'night' | 'unknown'

const dayTimes = new Set(['утро', 'день', 'рассвет', 'восход', 'полдень', 'раннее утро'])
const nightTimes = new Set(['вечер', 'ночь', 'закат', 'сумерки', 'полночь', 'поздний вечер'])

export function timeBand(time: string): TimeBand {
  const value = time.trim().toLowerCase()
  if (dayTimes.has(value)) return 'day'
  if (nightTimes.has(value)) return 'night'
  return 'unknown'
}

export const bandLabel = { day: 'День', night: 'Ночь', unknown: 'Время не указано' } as const

export function speakingCast(scene: Scene, decisions: Project['decisions']) {
  const names: string[] = []
  const seen = new Set<string>()
  for (const block of scene.blocks) {
    if (block.attrs.kind !== 'cue') continue
    const name = canonical(speaker(plain(block)), decisions)
    const id = name.trim().toLowerCase()
    if (!id || seen.has(id)) continue
    seen.add(id)
    names.push(name)
  }
  return names
}

export type PlanRow = {
  scene: Scene
  band: TimeBand
  speakers: string[]
  stunts: string[]
  departments: Category[]
}

export function planRows(p: Project, data: Analysis): PlanRow[] {
  return p.scenes.map((scene) => {
    const items = data.byScene.get(scene.id) || []
    const present = new Set(items.map((item) => item.cat))
    return {
      scene,
      band: timeBand(scene.time),
      speakers: speakingCast(scene, p.decisions),
      stunts: items.filter((item) => item.cat === 'Каскадёры').map((item) => item.name),
      departments: cats.filter((cat) => present.has(cat)),
    }
  })
}

function countBy(rows: PlanRow[], test: (row: PlanRow) => boolean) {
  return rows.filter(test).length
}

export function planSummary(rows: PlanRow[]) {
  const speakers = [1, 2, 3, 4, 5, 6].map((n) => ({
    key: String(n),
    label: n + (n === 1 ? ' говорящий' : ' говорящих'),
    count: countBy(rows, (row) => row.speakers.length === n),
  }))
  return {
    scenes: rows.length,
    day: countBy(rows, (row) => row.band === 'day'),
    night: countBy(rows, (row) => row.band === 'night'),
    unknownTime: countBy(rows, (row) => row.band === 'unknown'),
    silent: countBy(rows, (row) => row.speakers.length === 0),
    speakers,
    moreSpeakers: countBy(rows, (row) => row.speakers.length >= 7),
    stunts: countBy(rows, (row) => row.stunts.length > 0),
    places: (Object.keys(places) as (keyof typeof places)[]).map((place) => ({
      key: place,
      label: places[place],
      count: countBy(rows, (row) => row.scene.place === place),
    })),
    missingDay: countBy(rows, (row) => !row.scene.storyDay),
    departments: cats.map((cat) => ({
      key: cat,
      label: cat,
      count: countBy(rows, (row) => row.departments.includes(cat)),
    })),
  }
}
