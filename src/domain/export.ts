import { paragraphs } from './layout.ts'
import { places, type Project } from './model.ts'
import { bandLabel, planRows } from './plan.ts'
import { rendered, type Analysis } from './resources.ts'

export function screenplay(p: Project, working = false) {
  return paragraphs(p, working)
    .map((b) => '\n'.repeat(b.gap) + b.text)
    .join('\n')
}
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':')
export function rundown(p: Project) {
  const rows = [
    [
      'Блок',
      'От начала',
      'Длительность',
      'Место',
      'Синопсис',
      'Титры',
      'Вставки',
      'Закадровый текст',
      'Сценарный день',
    ],
  ]
  let elapsed: number | null = 0
  for (const s of p.scenes) {
    const notes = (type: string) =>
      s.blocks
        .filter((b) => b.attrs.kind === type)
        .map((b) => rendered(b, p))
        .join(' / ')
    rows.push([
      s.number,
      elapsed === null ? '' : clock(elapsed),
      s.duration ? clock(s.duration) : '',
      s.location,
      s.synopsis,
      notes('caption'),
      notes('insert'),
      notes('voice'),
      s.storyDay,
    ])
    if (!s.duration) elapsed = null
    else if (elapsed !== null) elapsed += s.duration
  }
  return '\ufeff' + rows.map((row) => row.map(field).join(';')).join('\r\n')
}
function field(value: string) {
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}
export function planCsv(p: Project, a: Analysis) {
  const rows = [
    [
      'Сцена',
      'Место',
      'Площадка',
      'Время',
      'Смена суток',
      'Сценарный день',
      'Говорящие',
      'Число говорящих',
      'Каскадёры',
      'Цеха',
    ],
  ]
  for (const row of planRows(p, a))
    rows.push([
      row.scene.number,
      row.scene.location,
      places[row.scene.place],
      row.scene.time,
      bandLabel[row.band],
      row.scene.storyDay,
      row.speakers.join(', '),
      String(row.speakers.length),
      row.stunts.join(', '),
      row.departments.join(', '),
    ])
  return '\ufeff' + rows.map((line) => line.map(field).join(';')).join('\r\n')
}
export function csv(a: Analysis) {
  const rows = [
    ['Категория', 'Ресурс', 'Сцена', 'Локация', 'Время', 'Сценарный день', 'Основание', 'Строка исходника'],
  ]
  const origins = new Map(
    [...a.byScene].map(([id, items]) => [
      id,
      new Map(items.map((i) => [i.cat + '|' + i.name.toLowerCase(), i])),
    ]),
  )
  for (const r of a.records)
    for (const s of r.scenes) {
      const entry = origins.get(s.id)?.get(r.cat + '|' + r.name.toLowerCase())
      const evidence = r.cat === 'Локации' ? s.raw || s.location : entry?.evidence
      const line = r.cat === 'Локации' ? s.line : entry?.line
      rows.push([
        r.cat,
        r.name,
        s.number,
        s.location,
        s.time,
        s.storyDay,
        evidence || '',
        line ? String(line) : '',
      ])
    }
  return '\ufeff' + rows.map((row) => row.map(field).join(';')).join('\r\n')
}
