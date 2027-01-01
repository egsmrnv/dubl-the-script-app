import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { strFromU8, unzipSync } from 'fflate'
import { schema, heading, para, plain } from '../src/domain/model.ts'
import {
  capacity,
  coverParagraphs,
  indents,
  layoutWarnings,
  page,
  paginate,
  paragraphs,
  rows,
  type Paragraph,
} from '../src/domain/layout.ts'
import { parse } from '../src/domain/parser.ts'
import { analyse } from '../src/domain/resources.ts'
import { screenplay, csv } from '../src/domain/export.ts'
import { word } from '../src/domain/word.ts'

const sample = () =>
  parse(
    'Черновое вступление\n\n7А. NT. ДАЧА - ВЕЧЕР\n\nВходит МАРИЯ.\n\nМария (ЗК): «Я здесь!»\n\nТИТР:\n\nДва месяца спустя',
    'Тест & пример',
  )
test('Оригинал Ольги Смирновой совпадает с предоставленным DOC', () => {
  const dir = new URL('../docs/references/format/', import.meta.url)
  const files = readdirSync(dir).filter((f) => f.endsWith('.doc'))
  assert.equal(files.length, 1)
  const file = readFileSync(new URL(files[0], dir))
  assert.equal(
    createHash('sha256').update(file).digest('hex'),
    'cb7d76c02884bbda55a5d81aefb2efc684e3b5fb333d42e33fc49b8a65e41d64',
  )
})
test('Поля, отступы и правый край ремарки заданы в миллиметрах', () => {
  assert.deepEqual([page.top, page.bottom, page.left, page.right, page.header], [25, 12.5, 37.5, 25, 12.5])
  assert.deepEqual([page.font, page.pt], ['Courier New', 12])
  assert.deepEqual(
    ['cue', 'dialogue', 'aside'].map((k) => page.left + indents[k as keyof typeof indents][0]),
    [105, 75, 92.5],
  )
  assert.equal(page.right + indents.aside[1], 70)
})
test('Шесть типов, регистр, отделение речи, титр, номера только в производстве', () => {
  const p = sample()
  const initial = structuredClone(p)
  assert.equal(
    screenplay(p),
    'НАТ. ДАЧА ВЕЧЕР\n\nВходит МАРИЯ.\n\nМАРИЯ\n(за кадром)\nЯ здесь!\n\nТИТР: Два месяца спустя',
  )
  assert.match(csv(analyse(p)), /7А/)
  assert.deepEqual(p, initial)
  assert.equal(p.intro.trim(), 'Черновое вступление')
})
test('Павильон означает ИНТ., неоднозначная площадка требует решения', () => {
  const p = parse('ПАВ. ДОМ ЗАКАТ\nЧасы тикают.\nИНТ/НАТ. ВАГОН ДЕНЬ\nСнег.', 'Метель')
  assert.equal(heading(p.scenes[0]), 'ИНТ. ДОМ ЗАКАТ')
  assert.equal(p.scenes[0].place, 'studio')
  assert.match(analyse(p).issues.at(-1)!.detail, /тип площадки/)
})
test('Группа речи без разрыва между именем, двумя ремарками и частями реплики', () => {
  const p = parse(
    'ИНТ. ДОМ ДЕНЬ\nВходит ОЛЯ.\n\nОЛЯ\n(Тихо) Слушай.\n(смеётся)\nПонял?\n\nДверь закрывается.',
    'Встреча',
  )
  assert.match(screenplay(p), /ОЛЯ\n\(тихо\)\nСлушай\.\n\(смеётся\)\nПонял\?\n\nДверь/)
  assert.deepEqual(
    analyse(p).issues.map((i) => i.title),
    ['Оформление ремарки'],
  )
})
test('На проверку попадают пропущенное действие, непредставленный герой и незакрытая ремарка', () => {
  const p = sample()
  p.scenes[0].blocks = [para('cue', 'ВИТЯ'), para('aside', 'в сторону')]
  assert.deepEqual(
    analyse(p)
      .issues.filter((i) => i.body)
      .map((i) => i.title),
    ['Нет описания действия', 'Ремарка вне речи', 'Проверьте первое появление'],
  )
})
test('Восстановление версии 0.1 сохраняет текст, старые атрибуты не влияют на документ', () => {
  const p = sample()
  const old: Record<string, unknown> = { ...p, profile: 'EXT / INT' }
  delete old.cover
  p.scenes[0].blocks[0].content![0].marks = [{ type: 'strong' }, { type: 'underline' }, { type: 'em' }]
  const restored = schema.parse(old)
  assert.equal(restored.cover.author, '')
  assert.equal(plain(restored.scenes[0].blocks[0]), 'Входит МАРИЯ.')
  assert.equal(restored.source, p.source)
  assert.ok(screenplay(restored).startsWith('НАТ. ДАЧА'))
  assert.equal('profile' in restored, false)
})
test('Строки 14 и 39 на титуле, контакты слева, нет выдуманных полей', () => {
  const p = sample()
  assert.equal(layoutWarnings(p).length, 1)
  p.cover = { author: 'Тестовый автор', basis: 'Оригинальный сценарий', contacts: 'Почта\nТелефон' }
  const cover = rows(coverParagraphs(p))
  let at = 0
  assert.deepEqual(
    cover.map((r) => (at += 1 + r.gap)),
    [14, 16, 18, 39, 40],
  )
  assert.equal(cover[0].text, 'ТЕСТ & ПРИМЕР')
  assert.deepEqual(layoutWarnings(p), [])
})
test('Перенос имени с ремаркой, заголовка с действием и целого титра', () => {
  const cases: Paragraph[][] = [
    [
      { kind: 'cue', text: 'ИВАН', gap: 1 },
      { kind: 'aside', text: '(шёпотом)', gap: 0 },
      { kind: 'dialogue', text: 'Пойдём.', gap: 0 },
    ],
    [
      { kind: 'heading', text: 'ИНТ. ДОМ ДЕНЬ', gap: 1 },
      { kind: 'action', text: 'Светает.', gap: 1 },
    ],
    [{ kind: 'caption', text: 'ТИТР: ' + 'Прошло '.repeat(14), gap: 1 }],
  ]
  for (const part of cases) {
    const first: Paragraph[] = Array.from({ length: capacity - 2 }, () => ({
      kind: 'action',
      text: 'Кадр.',
      gap: 0,
    }))
    const pages = paginate([...first, ...part])
    assert.equal(pages.length, 2)
    assert.equal(pages[0].at(-1)?.text, 'Кадр.')
    assert.equal(pages[1][0].kind, part[0].kind)
    assert.equal(pages[1][0].gap, 0)
  }
})
test('Перенос длинной речи между предложениями с пометкой и повтором имени', () => {
  const first: Paragraph[] = Array.from({ length: capacity - 9 }, () => ({
    kind: 'action',
    text: 'Туман.',
    gap: 0,
  }))
  const pages = paginate([
    ...first,
    { kind: 'cue', text: 'ИВАН', gap: 1 },
    { kind: 'dialogue', text: 'Вокруг полная тишина. '.repeat(15).trim(), gap: 0 },
  ])
  assert.equal(pages[0].at(-1)?.text, '(ДАЛЬШЕ)')
  assert.equal(pages[1][0].text, 'ИВАН (ПРОД.)')
  assert.ok(pages[0].filter((b) => b.kind === 'dialogue').length >= 2)
  assert.equal(
    pages
      .flat()
      .filter((b) => b.kind === 'dialogue')
      .map((b) => b.text)
      .join(' '),
    'Вокруг полная тишина. '.repeat(15).trim(),
  )
  assert.ok(pages[0].at(-2)!.text.endsWith('тишина.'))
  assert.ok(pages[1][1].text.startsWith('Вокруг'))
})
test('Ремарка между частями реплики не открывает страницу без имени', () => {
  const first: Paragraph[] = Array.from({ length: capacity - 4 }, () => ({
    kind: 'action',
    text: 'Кадр.',
    gap: 0,
  }))
  const pages = paginate([
    ...first,
    { kind: 'cue', text: 'ОЛЯ', gap: 1 },
    { kind: 'dialogue', text: 'Слушай.', gap: 0 },
    { kind: 'aside', text: '(смеётся)', gap: 0 },
    { kind: 'dialogue', text: 'Понял?', gap: 0 },
  ])
  assert.equal(pages.length, 2)
  assert.equal(pages[0].at(-1)?.text, 'Кадр.')
  assert.deepEqual(
    pages[1].map((row) => row.text),
    ['ОЛЯ', 'Слушай.', '(смеётся)', 'Понял?'],
  )
})
test('Перенос Е1 сохраняет ремарку между частями реплики', () => {
  const first: Paragraph[] = Array.from({ length: capacity - 9 }, () => ({
    kind: 'action',
    text: 'Туман.',
    gap: 0,
  }))
  const spoken = 'Вокруг полная тишина. '.repeat(8).trim()
  const pages = paginate([
    ...first,
    { kind: 'cue', text: 'ИВАН', gap: 1 },
    { kind: 'dialogue', text: spoken, gap: 0 },
    { kind: 'aside', text: '(тихо)', gap: 0 },
    { kind: 'dialogue', text: 'Потом снова тишина.', gap: 0 },
  ])
  assert.equal(pages[0].at(-1)?.text, '(ДАЛЬШЕ)')
  assert.equal(pages[1][0].text, 'ИВАН (ПРОД.)')
  assert.ok(pages[1].some((row) => row.kind === 'aside' && row.text === '(тихо)'))
  assert.ok(pages[1].some((row) => row.kind === 'dialogue' && row.text.includes('Потом снова тишина.')))
  assert.equal(
    pages.flat().some((row) => row.kind === 'dialogue' && row.text.includes('(тихо)')),
    false,
  )
  assert.equal(
    pages
      .flat()
      .filter((row) => row.kind === 'dialogue')
      .map((row) => row.text)
      .join(' '),
    spoken + ' Потом снова тишина.',
  )
})
test('Редактируемый DOCX содержит стили, две секции, единственный колонтитул и чистый текст', () => {
  const p = sample()
  p.cover.author = 'Автор <А>'
  const files = unzipSync(word(p))
  const doc = strFromU8(files['word/document.xml'])
  const styles = strFromU8(files['word/styles.xml'])
  assert.equal(doc.match(/<w:sectPr>/g)?.length, 2)
  assert.equal(doc.match(/<w:headerReference/g)?.length, 1)
  assert.match(doc, /w:start="1"/)
  assert.match(doc, /w:top="1417" w:right="1417" w:bottom="709" w:left="2126" w:header="709"/)
  assert.match(doc, /ТЕСТ &amp; ПРИМЕР/)
  assert.match(doc, /Автор &lt;А&gt;/)
  assert.doesNotMatch(doc, /Черновое вступление|7А\.|NT\./)
  assert.doesNotMatch(doc + styles, /<w:(b|i|u)(?:\s|\/|>)/)
  assert.match(styles, /w:ascii="Courier New"/)
  assert.match(styles, /w:sz w:val="24"/)
  assert.match(styles, /w:left="3118" w:right="2551"/)
  assert.match(strFromU8(files['word/header1.xml']), /w:instr="PAGE"/)
  assert.equal(paragraphs(p).filter((b) => b.kind === 'caption').length, 1)
  const speech = parse('ИНТ. ДОМ ДЕНЬ\nВходит ОЛЯ.\n\nОЛЯ\nСлушай.\n(смеётся)\nПонял?', 'Смех')
  const speechDoc = strFromU8(unzipSync(word(speech))['word/document.xml'])
  assert.match(speechDoc, /Слушай\.<\/w:t><\/w:r><\/w:p>/)
  assert.match(speechDoc, /<w:pStyle w:val="dialogue"\/><w:keepNext\/><\/w:pPr><w:r><w:t xml:space="preserve">Слушай\./)
})

test('Точные часы и относительное время требуют уточнения, год воспоминания допустим', () => {
  const p = parse(
    'ИНТ. ПОРТ 22:31\nСнег.\n\nНАТ. ПРИЧАЛ ПОЗЖЕ\nСмеркается.\n\nИНТ. ДОМ – 1987, ВОСПОМИНАНИЕ\nГорит свеча.',
    'Снег',
  )
  assert.equal(p.scenes[0].location, 'Порт')
  assert.equal(p.scenes[0].time, '22:31')
  assert.equal(heading(p.scenes[2]), 'ИНТ. ДОМ 1987, ВОСПОМИНАНИЕ')
  assert.deepEqual(
    analyse(p).issues.map((i) => i.title),
    ['Точное время в заголовке', 'Уточните время суток'],
  )
  assert.equal(parse(screenplay(p), p.title).scenes[2].time, p.scenes[2].time)
})
test('Длинное предложение переносится целиком, без искусственной точки в середине', () => {
  const first: Paragraph[] = Array.from({ length: capacity - 9 }, () => ({
    kind: 'action',
    text: 'Туман.',
    gap: 0,
  }))
  const text = 'Всё дальше и дальше '.repeat(14).trim() + '.'
  const pages = paginate([...first, { kind: 'cue', text: 'ОЛЯ', gap: 1 }, { kind: 'dialogue', text, gap: 0 }])
  assert.equal(pages[1][0].text, 'ОЛЯ')
  assert.equal(
    pages[1]
      .slice(1)
      .map((b) => b.text)
      .join(' '),
    text,
  )
})

test('Рабочий документ выводит заданные дни и номера, литературный следует пособию', () => {
  const p = parse(
    '12А. НАТ. ПОРТ УТРО [СД 2]\nМимо идёт АННА.\n\n13. ИНТ. КАЮТА ДЕНЬ\nТишина.\n\n14. НАТ. ПОРТ ВЕЧЕР [СД 12Б]\nАННА уходит.',
    'Дни',
  )
  const original = p.source
  const working = screenplay(p, true)
  assert.match(working, /12А\. НАТ\. ПОРТ УТРО \[СД 2\]/u)
  assert.match(working, /13\. ИНТ\. КАЮТА ДЕНЬ\n/u)
  const restored = parse(working, p.title)
  assert.deepEqual(
    restored.scenes.map((s) => [s.number, s.storyDay]),
    p.scenes.map((s) => [s.number, s.storyDay]),
  )
  assert.doesNotMatch(screenplay(p), /\[СД|12А\./u)
  const xml = strFromU8(unzipSync(word(p, true))['word/document.xml'])
  assert.match(xml, /14\. НАТ\. ПОРТ ВЕЧЕР \[СД 12Б\]/u)
  assert.doesNotMatch(strFromU8(unzipSync(word(p))['word/document.xml']), /\[СД/u)
  assert.equal(p.source, original)
})
