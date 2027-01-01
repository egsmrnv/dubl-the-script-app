import test from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '../src/domain/parser.ts'
import { schema, itemKey, plain } from '../src/domain/model.ts'
import { analyse } from '../src/domain/resources.ts'
import { findCatalog, findCharacter, hideToken, readProject, syncCatalog } from '../src/domain/catalog.ts'
import { csv, screenplay } from '../src/domain/export.ts'
import { demo } from '../src/domain/demo.ts'

test('Старая копия dubl/1 без каталога открывается и заполняет записи', () => {
  const p = parse(
    'НАТ. САД — ДЕНЬ\nЕгор Смирнов\nПривет!\n\nИНТ. ДОМ — НОЧЬ\nНа столе билет.\n\nСмирнов Егор\nДо связи.',
    'Копия',
  )
  p.decisions = [{ a: 'Егор Смирнов', b: 'Смирнов Егор', chosen: '' }]
  p.scenes[0].notes = 'Проверить свет.'
  const old = JSON.parse(JSON.stringify(p)) as Record<string, unknown>
  delete old.catalog
  delete old.characters
  const restored = readProject(old)
  assert.equal(restored.format, 'dubl/1')
  assert.equal(restored.source, p.source)
  assert.equal(restored.scenes.length, p.scenes.length)
  assert.equal(restored.scenes[0].notes, 'Проверить свет.')
  assert.deepEqual(restored.decisions, p.decisions)
  assert.equal(plain(restored.scenes[0].blocks[0]), plain(p.scenes[0].blocks[0]))
  assert.ok(restored.catalog.length)
  assert.ok(restored.characters.length)
  assert.ok(restored.catalog.some((entry) => entry.cat === 'Локации' && entry.name === 'Сад'))
  assert.ok(restored.characters.some((c) => c.name === 'Егор Смирнов' || c.aliases.includes('Егор Смирнов')))
  assert.equal(schema.parse(old).catalog.length, 0)
  assert.equal(schema.parse(old).characters.length, 0)
})

test('Повторный разбор сохраняет идентификаторы каталога и персонажей', () => {
  const p = parse('1. НАТ. ПАРК — ДЕНЬ\nНа скамейке билет.\n\nАННА\nЖди.\n\n2. НАТ. ПАРК — ВЕЧЕР\nТишина.', 'Парк')
  const ticket = findCatalog(p, 'Реквизит', 'Билет')
  const park = findCatalog(p, 'Локации', 'ПАРК')
  const anna = findCharacter(p, 'Анна')
  assert.ok(ticket?.id && park?.id && anna?.id)
  assert.equal(p.catalog.filter((entry) => entry.cat === 'Локации' && entry.name.toLowerCase() === 'парк').length, 1)
  const again = syncCatalog(p)
  assert.equal(again, p)
  assert.equal(findCatalog(again, 'Реквизит', 'Билет')?.id, ticket.id)
  assert.equal(findCatalog(again, 'Локации', 'парк')?.id, park.id)
  assert.equal(findCharacter(again, 'Анна')?.id, anna.id)
  const first = analyse(p)
  const second = analyse(p)
  assert.equal(first.records.find((r) => r.name === 'Билет')?.id, ticket.id)
  assert.equal(second.records.find((r) => r.name === 'Билет')?.id, ticket.id)
  assert.equal(first.records.find((r) => r.cat === 'Локации')?.id, park.id)
  assert.equal(analyse(p).records.filter((r) => r.cat === 'Локации').length, 1)
})

test('Объединение имён обновляет персонажа, отмена возвращает раздельные записи', () => {
  const src =
    'НАТ. САД — ДЕНЬ\nЕгор Смирнов\n(тихо)\nПривет!\n\nИНТ. ДОМ — НОЧЬ\nСмирнов Егор (ЗК): До связи.'
  const p = parse(src, 'Проба')
  assert.equal(p.characters.length, 2)
  const pair = analyse(p).issues.find((i) => i.pair)!.pair!
  const chosen = p.characters.find((c) => c.name === pair.a)!
  p.decisions = [{ ...pair, chosen: pair.a }]
  const merged = syncCatalog(p)
  assert.equal(merged.characters.length, 1)
  assert.equal(merged.characters[0].id, chosen.id)
  assert.equal(merged.characters[0].name, pair.a)
  assert.ok(merged.characters[0].aliases.some((alias) => alias === pair.b))
  assert.equal(analyse(merged).records.filter((r) => r.cat === 'Персонажи').length, 1)
  assert.match(screenplay(merged), /ЕГОР СМИРНОВ\n\(за кадром\)\nДо связи\./)
  assert.equal(plain(merged.scenes[1].blocks[0]), 'Смирнов Егор (ЗК)')
  assert.equal(merged.source, src)
  merged.decisions = []
  const split = syncCatalog(merged)
  assert.equal(split.characters.length, 2)
  assert.ok(split.characters.some((c) => c.id === chosen.id && c.name === pair.a && c.aliases.length === 0))
  assert.ok(split.characters.some((c) => c.name === pair.b))
  assert.equal(analyse(split).records.filter((r) => r.cat === 'Персонажи').length, 2)
})

test('Старый ключ hidden cat|name продолжает скрывать ресурс', () => {
  const p = demo()
  const scene = p.scenes[2]
  const ticket = findCatalog(p, 'Реквизит', 'Билет')
  assert.ok(ticket)
  scene.hidden = [itemKey({ cat: 'Реквизит', name: 'Билет' })]
  assert.equal(
    analyse(p).byScene.get(scene.id)?.some((item) => item.name === 'Билет'),
    false,
  )
  scene.hidden = [ticket.id]
  assert.equal(
    analyse(p).byScene.get(scene.id)?.some((item) => item.name === 'Билет'),
    false,
  )
  scene.hidden = [hideToken(p, { cat: 'Реквизит', name: 'Билет' })]
  assert.ok(!analyse(p).records.some((r) => r.name === 'Билет' && r.scenes.some((s) => s.id === scene.id)))
  scene.hidden = []
  assert.ok(analyse(p).byScene.get(scene.id)?.some((item) => item.name === 'Билет'))
})

test('Ведомость, статистика и CSV работают после появления каталога', () => {
  const p = demo()
  const data = analyse(p)
  assert.ok(data.records.length)
  assert.ok(csv(data).includes('Билет'))
  assert.ok(p.catalog.every((entry) => entry.id && entry.cat && entry.name))
  assert.ok(p.characters.every((c) => c.id && c.name && Array.isArray(c.aliases)))
  assert.equal(schema.parse(JSON.parse(JSON.stringify(p))).catalog.length, p.catalog.length)
})
