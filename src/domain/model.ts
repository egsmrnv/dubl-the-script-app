import { z } from 'zod'

export const kinds = {
  action: 'Действие',
  cue: 'Персонаж',
  dialogue: 'Реплика',
  aside: 'Ремарка',
  transition: 'Переход',
  caption: 'Титр',
  voice: 'Закадровый текст',
  insert: 'Видеовставка',
} as const
export type Kind = keyof typeof kinds
export const places = {
  ext: 'Натура',
  int: 'Интерьер',
  both: 'Интерьер и натура',
  studio: 'Павильон',
  unknown: 'Не указано',
} as const
export type Place = keyof typeof places
export const emptyCover = { author: '', basis: '', contacts: '' }
export const cats = [
  'Персонажи',
  'Реквизит',
  'Транспорт',
  'Костюмы',
  'Грим',
  'Массовка',
  'Животные',
  'Каскадёры',
  'Спецэффекты',
  'Звук',
  'Техника',
  'Другое',
] as const
export type Category = (typeof cats)[number]
const run = z.object({
  type: z.literal('text'),
  text: z.string().min(1),
  marks: z.array(z.object({ type: z.enum(['strong', 'em', 'underline']) })).optional(),
})
const block = z.object({
  type: z.literal('paragraph'),
  attrs: z.object({
    kind: z.enum(Object.keys(kinds) as Kind[]),
    line: z.number().int().nonnegative().optional(),
    colon: z.boolean().optional(),
  }),
  content: z.array(run).optional(),
})
export type Block = z.infer<typeof block>
const item = z.object({ cat: z.enum(cats), name: z.string().trim().min(1) })
export type Item = z.infer<typeof item>
export const catalogCats = ['Локации', ...cats] as const
export type CatalogCategory = (typeof catalogCats)[number]
const character = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  aliases: z.array(z.string().trim().min(1)).default([]),
})
export type Character = z.infer<typeof character>
const catalogEntry = z.object({
  id: z.string().min(1),
  cat: z.enum(catalogCats),
  name: z.string().trim().min(1),
})
export type CatalogEntry = z.infer<typeof catalogEntry>
const scene = z.object({
  storyDay: z.string().default(''),
  dayConflict: z.string().default(''),
  duration: z.number().int().nonnegative().max(599999).default(0),
  id: z.string().min(1),
  number: z.string(),
  place: z.enum(Object.keys(places) as Place[]),
  location: z.string(),
  time: z.string(),
  raw: z.string(),
  line: z.number().int().nonnegative(),
  blocks: z.array(block).min(1),
  synopsis: z.string(),
  notes: z.string(),
  manual: z.array(item),
  hidden: z.array(z.string()),
  confirmed: z.boolean(),
})
export type Scene = z.infer<typeof scene>
export const schema = z
  .object({
    format: z.literal('dubl/1'),
    title: z.string().trim().min(1),
    id: z.string(),
    cover: z
      .object({ author: z.string(), basis: z.string(), contacts: z.string() })
      .default({ ...emptyCover }),
    notation: z.enum(['ru', 'en']).default('ru'),
    scanCats: z.array(z.enum(cats)).default([...cats]),
    mode: z.enum(['Кинофильм', 'Телепрограмма']),
    source: z.string(),
    intro: z.string(),
    scenes: z.array(scene).min(1),
    decisions: z.array(
      z
        .object({ a: z.string().min(1), b: z.string().min(1), chosen: z.string() })
        .refine((d) => !d.chosen || d.chosen === d.a || d.chosen === d.b),
    ),
    characters: z.array(character).default([]),
    catalog: z.array(catalogEntry).default([]),
  })
  .refine((p) => new Set(p.scenes.map((s) => s.id)).size === p.scenes.length)
  .refine((p) => new Set(p.characters.map((c) => c.id)).size === p.characters.length)
  .refine((p) => new Set(p.catalog.map((c) => c.id)).size === p.catalog.length)
export type Project = z.infer<typeof schema>
export type Decision = Project['decisions'][number]
export const plain = (b: Block) => b.content?.map((c) => c.text).join('') ?? ''
export const para = (kind: Kind, text = ''): Block => ({
  type: 'paragraph',
  attrs: { kind },
  ...(text ? { content: [{ type: 'text', text }] } : {}),
})
export const newScene = (number: string): Scene => ({
  duration: 0,
  storyDay: '',
  dayConflict: '',
  id: crypto.randomUUID(),
  number,
  location: '',
  time: '',
  place: 'unknown',
  raw: '',
  line: 0,
  blocks: [para('action')],
  notes: '',
  synopsis: '',
  manual: [],
  hidden: [],
  confirmed: false,
})
export const create = (title: string): Project => ({
  format: 'dubl/1',
  id: crypto.randomUUID(),
  title,
  source: '',
  intro: '',
  cover: { ...emptyCover },
  mode: 'Кинофильм',
  notation: 'ru',
  scanCats: [...cats],
  scenes: [newScene('1')],
  decisions: [],
  characters: [],
  catalog: [],
})
export const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
export const titleCase = (s: string) => (s === s.toUpperCase() ? s.slice(0, 1) + s.slice(1).toLowerCase() : s)
export const formal = (s: string) => s.trim().split(/\s+/).map(titleCase).join(' ')
export const itemKey = (i: Item) => i.cat + '|' + key(i.name)
export const code = (s: Scene, notation: Project['notation'] = 'ru') => {
  const inside = notation === 'ru' ? 'ИНТ' : 'INT'
  return { int: inside, ext: notation === 'ru' ? 'НАТ' : 'EXT', studio: inside, both: '', unknown: '' }[
    s.place
  ]
}
export function heading(s: Scene, notation: Project['notation'] = 'ru') {
  const tag = code(s, notation)
  return [tag && tag + '.', s.location.trim(), s.time.trim()].filter(Boolean).join(' ').toUpperCase()
}
// Production view of the same scene. The literary heading ends at time of day.
export function workingHeading(s: Scene, notation: Project['notation'] = 'ru', numbered = false) {
  const slug = heading(s, notation)
  return [numbered && s.number ? s.number + '.' : '', slug, s.storyDay ? '[СД ' + s.storyDay + ']' : '']
    .filter(Boolean)
    .join(' ')
}
export const numberFor = (p: Project) =>
  String(Math.max(0, ...p.scenes.map((s) => Number(s.number.match(/^\d{1,8}/)?.[0] || 0))) + 1)
