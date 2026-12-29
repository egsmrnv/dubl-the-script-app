import { heading, type Project } from './model.ts'
import { rendered, type Analysis } from './resources.ts'

export function screenplay(p: Project) {
  return [
    p.intro,
    ...p.scenes.map((s) => {
      const lines = [heading(s, p)]
      for (const b of s.blocks) {
        const k = b.attrs.kind
        if (k !== 'dialogue' && k !== 'aside') lines.push('')
        lines.push(rendered(b, p))
      }
      return lines.join('\n')
    }),
  ]
    .filter(Boolean)
    .join('\n\n')
}
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':')
export function rundown(p: Project) {
  const rows = [
    ['Блок', 'От начала', 'Длительность', 'Место', 'Синопсис', 'Титры', 'Вставки', 'Закадровый текст'],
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
export function csv(a: Analysis) {
  const rows = [['Категория', 'Ресурс', 'Сцена', 'Локация', 'Время', 'Основание']]
  for (const r of a.records)
    for (const s of r.scenes) {
      const evidence =
        r.cat === 'Локации'
          ? s.raw || s.location
          : a.byScene.get(s.id)?.find((i) => i.cat === r.cat && i.name.toLowerCase() === r.name.toLowerCase())
              ?.evidence
      rows.push([r.cat, r.name, s.number, s.location, s.time, evidence || ''])
    }
  return '\ufeff' + rows.map((row) => row.map(field).join(';')).join('\r\n')
}
