import assert from 'node:assert/strict'
import test from 'node:test'
import { unzipSync, strFromU8 } from 'fflate'
import { demo } from '../src/domain/demo.ts'
import { documentXmlText } from '../src/domain/docx.ts'
import { heading } from '../src/domain/model.ts'
import { parse } from '../src/domain/parser.ts'
import { word } from '../src/domain/word.ts'
import { screenplay } from '../src/domain/export.ts'

test('Литературный DOCX после извлечения абзацев снова даёт те же сцены', () => {
  const p = demo()
  p.cover = { author: 'Иван Тестов', basis: 'Оригинальный сценарий', contacts: 'студия' }
  const xml = strFromU8(unzipSync(word(p))['word/document.xml'])
  const text = documentXmlText(xml)
  const restored = parse(text, p.title)
  assert.equal(restored.scenes.length, p.scenes.length)
  assert.deepEqual(
    restored.scenes.map((scene) => heading(scene)),
    p.scenes.map((scene) => heading(scene)),
  )
  assert.match(restored.intro, /ПОСЛЕДНИЙ РЕЙС/)
  assert.match(restored.intro, /Иван Тестов/)
  assert.equal(screenplay(restored), screenplay(p))
})

test('Рабочий DOCX сохраняет номера сцен и сценарные дни при повторном чтении', () => {
  const p = demo()
  const xml = strFromU8(unzipSync(word(p, true))['word/document.xml'])
  const restored = parse(documentXmlText(xml), p.title)
  assert.deepEqual(
    restored.scenes.map((scene) => [scene.number, scene.storyDay, heading(scene)]),
    p.scenes.map((scene) => [scene.number, scene.storyDay, heading(scene)]),
  )
})
