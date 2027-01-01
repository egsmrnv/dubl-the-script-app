import {
  cats,
  itemKey,
  key,
  schema,
  type CatalogCategory,
  type CatalogEntry,
  type Character,
  type Item,
  type Project,
} from './model.ts'
import { analyse, canonical } from './resources.ts'

export function findCatalog(p: Project, cat: CatalogCategory, name: string) {
  const n = key(name)
  return (p.catalog ?? []).find((entry) => entry.cat === cat && key(entry.name) === n)
}
export function findCharacter(p: Project, name: string) {
  const n = key(name)
  return (p.characters ?? []).find((c) => key(c.name) === n || c.aliases.some((alias) => key(alias) === n))
}
export function entryId(p: Project, item: Item) {
  if (item.cat === 'Персонажи') return findCharacter(p, item.name)?.id
  return findCatalog(p, item.cat, item.name)?.id
}
export function hideToken(p: Project, item: Item) {
  return entryId(p, item) || itemKey(item)
}
export function concealed(p: Project, hidden: Set<string> | undefined, item: Item, itemId = itemKey(item)) {
  if (!hidden) return false
  if (hidden.has(itemId) || hidden.has(itemKey(item))) return true
  const id = entryId(p, item)
  if (id && hidden.has(id)) return true
  if (item.cat !== 'Персонажи') return false
  const character = findCharacter(p, item.name)
  if (!character) return false
  if (hidden.has(itemKey({ cat: 'Персонажи', name: character.name }))) return true
  return character.aliases.some((alias) => hidden.has(itemKey({ cat: 'Персонажи', name: alias })))
}
function aliasesOf(name: string, raw: string[], decisions: Project['decisions']) {
  const seen = new Set<string>([key(name)])
  const aliases: string[] = []
  for (const other of raw) {
    if (seen.has(key(other))) continue
    if (key(canonical(other, decisions)) !== key(name)) continue
    aliases.push(other)
    seen.add(key(other))
  }
  for (const d of decisions) {
    if (!d.chosen) continue
    if (key(canonical(d.chosen, decisions)) !== key(name) && key(d.chosen) !== key(name)) continue
    for (const n of [d.a, d.b]) {
      if (seen.has(key(n))) continue
      if (key(canonical(n, decisions)) !== key(name) && key(n) !== key(name)) continue
      aliases.push(n)
      seen.add(key(n))
    }
  }
  return aliases
}
function sameCatalog(a: CatalogEntry[], b: CatalogEntry[]) {
  return (
    a.length === b.length &&
    a.every((entry, i) => entry.id === b[i].id && entry.cat === b[i].cat && entry.name === b[i].name)
  )
}
function sameCharacters(a: Character[], b: Character[]) {
  return (
    a.length === b.length &&
    a.every(
      (c, i) =>
        c.id === b[i].id &&
        c.name === b[i].name &&
        c.aliases.length === b[i].aliases.length &&
        c.aliases.every((alias, j) => alias === b[i].aliases[j]),
    )
  )
}
function takeCatalog(
  previous: CatalogEntry[],
  used: Set<string>,
  cat: CatalogCategory,
  name: string,
): CatalogEntry {
  const found = previous.find((entry) => entry.cat === cat && key(entry.name) === key(name) && !used.has(entry.id))
  const id = found?.id ?? crypto.randomUUID()
  used.add(id)
  return { id, cat, name: found?.name ?? name }
}
function takeCharacter(previous: Character[], used: Set<string>, name: string, aliases: string[]): Character {
  const found =
    previous.find((c) => !used.has(c.id) && key(c.name) === key(name)) ||
    previous.find((c) => !used.has(c.id) && c.aliases.some((alias) => key(alias) === key(name))) ||
    aliases
      .map(
        (alias) =>
          previous.find((c) => !used.has(c.id) && key(c.name) === key(alias)) ||
          previous.find((c) => !used.has(c.id) && c.aliases.some((a) => key(a) === key(alias))),
      )
      .find(Boolean)
  const id = found?.id ?? crypto.randomUUID()
  used.add(id)
  return { id, name, aliases }
}

export function syncCatalog(p: Project): Project {
  const previousCatalog = p.catalog ?? []
  const previousCharacters = p.characters ?? []
  const snapshot = analyse({ ...p, scanCats: [...cats], catalog: previousCatalog, characters: previousCharacters })
  const rawNames = analyse({
    ...p,
    scanCats: [...cats],
    decisions: [],
    catalog: previousCatalog,
    characters: previousCharacters,
  })
    .records.filter((r) => r.cat === 'Персонажи')
    .map((r) => r.name)
  const catalog: CatalogEntry[] = []
  const usedCatalog = new Set<string>()
  for (const scene of p.scenes) {
    if (!scene.location.trim()) continue
    if (catalog.some((entry) => entry.cat === 'Локации' && key(entry.name) === key(scene.location))) continue
    catalog.push(takeCatalog(previousCatalog, usedCatalog, 'Локации', scene.location))
  }
  const characters: Character[] = []
  const usedCharacters = new Set<string>()
  for (const record of snapshot.records) {
    if (record.cat === 'Локации') continue
    if (record.cat === 'Персонажи') {
      if (characters.some((c) => key(c.name) === key(record.name))) continue
      characters.push(takeCharacter(previousCharacters, usedCharacters, record.name, aliasesOf(record.name, rawNames, p.decisions)))
      continue
    }
    if (catalog.some((entry) => entry.cat === record.cat && key(entry.name) === key(record.name))) continue
    catalog.push(takeCatalog(previousCatalog, usedCatalog, record.cat, record.name))
  }
  if (sameCatalog(previousCatalog, catalog) && sameCharacters(previousCharacters, characters)) {
    if (p.catalog === previousCatalog && p.characters === previousCharacters) return p
    return { ...p, catalog: previousCatalog, characters: previousCharacters }
  }
  return { ...p, catalog, characters }
}

export function remember(p: Project, item: Item): Project {
  if (item.cat === 'Персонажи') {
    if (findCharacter(p, item.name)) return p
    return {
      ...p,
      characters: [...p.characters, { id: crypto.randomUUID(), name: item.name, aliases: [] }],
    }
  }
  if (findCatalog(p, item.cat, item.name)) return p
  return {
    ...p,
    catalog: [...p.catalog, { id: crypto.randomUUID(), cat: item.cat, name: item.name }],
  }
}

export function readProject(raw: unknown): Project {
  return syncCatalog(schema.parse(raw))
}
