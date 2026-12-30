import type { Scene } from './model.ts'

// Production metadata only. Daylight, exact dates and scene order do not imply a story day.
export function dayValue(raw: string) {
  const t = raw.trim().toUpperCase()
  return /^\d{1,5}[A-ZА-ЯЁ]?$/u.test(t) ? t.replace(/^0+(?=\d)/, '') : ''
}
const marker = String.raw`(?:(?:СЦЕНАРНЫЙ\s+ДЕНЬ|СЦ\.?\s*ДЕНЬ|С\.?\s*Д\.?|STORY\s+DAY|ДЕНЬ|DAY)\s*[:№#.=–—-]?\s*№?\s*(\d{1,5}[A-ZА-ЯЁ]?)|(\d{1,5})(?:-?Й)?\s+СЦЕНАРНЫЙ\s+ДЕНЬ)`
const separate = new RegExp('^' + marker + '[.]?$', 'iu')
const start = new RegExp(
  String.raw`^(?:[\[(]\s*)?` + marker + String.raw`(?:\s*[\])])?(?:\s*[|:.,–—-]\s*|\s+)`,
  'iu',
)
const end = new RegExp(
  String.raw`(?:^|[\s|,;–—-]|[\[(])(?:[\[(]\s*)?` + marker + String.raw`\s*[\])]?[.]?$`,
  'iu',
)
function value(m: RegExpExecArray) {
  return dayValue(m[1] || m[2])
}
export function dayLine(text: string) {
  if (text.length > 96) return ''
  const m = separate.exec(
    text
      .trim()
      .replace(/^[\[(]|[\])]$/g, '')
      .trim(),
  )
  return m ? value(m) : ''
}
export function extractDay(input: string) {
  const a = start.exec(input)
  let text = a ? input.slice(a[0].length) : input
  const b = end.exec(text)
  if (b) text = text.slice(0, b.index).replace(/[\s|,;–—-]+$/u, '')
  const first = a ? value(a) : '',
    last = b ? value(b) : ''
  const dayConflict = first && last && first !== last ? [first, last].join(' / ') : ''
  return { text, storyDay: dayConflict ? '' : first || last, dayConflict }
}
export function applyDay(scenes: Scene[], from: number, to: number, raw: string, overwrite = false) {
  const storyDay = dayValue(raw)
  if (!storyDay || from < 0 || to >= scenes.length || from > to) return scenes
  return scenes.map((s, i) =>
    i < from || i > to || (!overwrite && (s.storyDay || s.dayConflict))
      ? s
      : { ...s, storyDay, dayConflict: '' },
  )
}
export function dayChoices(scenes: Scene[]) {
  const counts = new Map<string, number>()
  for (const s of scenes) counts.set(s.storyDay, (counts.get(s.storyDay) ?? 0) + 1)
  const compare = new Intl.Collator('ru', { numeric: true })
  return [...counts].sort(([a], [b]) => compare.compare(a, b))
}
export function dayMatch(s: Scene, filter: string) {
  return !filter || (filter === '?' ? !s.storyDay : s.storyDay === filter)
}
