import { dayChoices, dayMatch } from './days.ts'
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

export type PlanFilter = {
  band?: string
  speakers?: string
  stunts?: string
  day?: string
  cat?: string
  place?: string
  location?: string
}

export type CountItem = { key: string; label: string; count: number }

export function matchPlanRow(row: PlanRow, filter: PlanFilter) {
  if (filter.band && row.band !== filter.band) return false
  if (filter.speakers === '0' && row.speakers.length !== 0) return false
  if (filter.speakers === '7' && row.speakers.length < 7) return false
  if (
    filter.speakers &&
    filter.speakers !== '0' &&
    filter.speakers !== '7' &&
    row.speakers.length !== Number(filter.speakers)
  )
    return false
  if (filter.stunts === '1' && !row.stunts.length) return false
  if (filter.stunts === '0' && row.stunts.length) return false
  if (filter.day && !dayMatch(row.scene, filter.day)) return false
  if (filter.cat && !row.departments.some((cat) => cat === filter.cat)) return false
  if (filter.place && row.scene.place !== filter.place) return false
  if (filter.location && (row.scene.location || 'Без места') !== filter.location) return false
  return true
}

function tally(rows: PlanRow[], keyOf: (row: PlanRow) => string, labelOf: (key: string) => string) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const key = keyOf(row)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts].map(([key, count]) => ({ key, label: labelOf(key), count }))
}

export function statsSeries(rows: PlanRow[]) {
  const summary = planSummary(rows)
  const days = dayChoices(rows.map((row) => row.scene)).map(([day, count]) => ({
    key: day || '?',
    label: day ? 'День ' + day : 'День не указан',
    count,
  }))
  const locations = tally(
    rows,
    (row) => row.scene.location || 'Без места',
    (key) => key,
  ).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ru'))
  return {
    bands: [
      { key: 'day', label: 'Дневные', count: summary.day },
      { key: 'night', label: 'Ночные', count: summary.night },
      { key: 'unknown', label: 'Время не указано', count: summary.unknownTime },
    ].filter((item) => item.count),
    stunts: [
      { key: '1', label: 'С каскадёрами', count: summary.stunts },
      { key: '0', label: 'Без каскадёров', count: rows.length - summary.stunts },
    ].filter((item) => item.count),
    speakers: [
      { key: '0', label: 'Без реплик', count: summary.silent },
      ...summary.speakers,
      { key: '7', label: '7 говорящих и больше', count: summary.moreSpeakers },
    ].filter((item) => item.count),
    departments: summary.departments.filter((item) => item.count),
    places: summary.places.filter((item) => item.count),
    locations,
    days,
    sequence: rows.map((row) => ({
      id: row.scene.id,
      number: row.scene.number,
      speakers: row.speakers.length,
      band: row.band,
    })),
  }
}
