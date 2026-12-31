import assert from 'node:assert/strict'
import test from 'node:test'
import { heading, plain } from '../src/domain/model.ts'
import { parse } from '../src/domain/parser.ts'
import { screenplay } from '../src/domain/export.ts'
import { remark } from '../src/domain/typography.ts'

const source = `Title: Проба
Author: Иван Тестов

INT. КАССА - DAY

Кассир протягивает билет. [[проверить реквизит]]

КАССИР
Обратный брать будете?

/*
INT. УДАЛЁННАЯ - NIGHT

СКРЫТЫЙ
Этой сцены нет.
*/

EXT. ПЕРРОН - NIGHT #3#

АННА ^
Ты чуть не забыл.

!SCANNING THE AISLES

> THE END <

===
`

test('Fountain не переносит вычеркнутые сцены, заметки и служебные знаки в рабочую копию', () => {
  const p = parse(source, 'Проба')
  assert.equal(p.source, source)
  assert.match(p.intro, /Title: Проба/)
  assert.deepEqual(
    p.scenes.map((scene) => [scene.number, heading(scene)]),
    [
      ['1', 'ИНТ. КАССА ДЕНЬ'],
      ['3', 'НАТ. ПЕРРОН НОЧЬ'],
    ],
  )
  assert.equal(p.scenes[1].line, source.split('\n').findIndex((line) => line.startsWith('EXT. ПЕРРОН')) + 1)
  const body = p.scenes.flatMap((scene) => scene.blocks.map((block) => plain(block))).join('\n')
  assert.doesNotMatch(body, /УДАЛЁННАЯ|проверить реквизит|\[\[|\/\*|\^|===/)
  assert.equal(plain(p.scenes[0].blocks[0]), 'Кассир протягивает билет.')
  assert.deepEqual(
    p.scenes[1].blocks.map((block) => [block.attrs.kind, plain(block)]),
    [
      ['cue', 'АННА'],
      ['dialogue', 'Ты чуть не забыл.'],
      ['action', 'SCANNING THE AISLES'],
      ['action', 'THE END'],
    ],
  )
})

test('Ремарки V.O. и O.S. выводятся как закадровая речь', () => {
  assert.equal(remark('(V.O.)'), '(за кадром)')
  assert.equal(remark('(O.S.)'), '(за кадром)')
  const p = parse('INT. ROOM - NIGHT\n\nJOHN (O.S.)\nHey.\n', 'Ремарка')
  assert.match(screenplay(p), /JOHN\n\(за кадром\)\nHey\./)
})
