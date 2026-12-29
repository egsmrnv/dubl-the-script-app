import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Schema, Fragment, Slice } from 'prosemirror-model'
import { EditorState, type Command } from 'prosemirror-state'
import { EditorView, Decoration, DecorationSet } from 'prosemirror-view'
import { baseKeymap, splitBlockAs, toggleMark } from 'prosemirror-commands'
import { keymap } from 'prosemirror-keymap'
import { history, undo, redo } from 'prosemirror-history'
import {
  PanelLeft,
  PanelRight,
  Undo2,
  Redo2,
  ChevronDown,
  Maximize,
  Minimize,
  Bold,
  Italic,
  Underline,
} from 'lucide-react'
import {
  heading,
  kinds,
  itemKey,
  newScene,
  numberFor,
  plain,
  para,
  type Block,
  type Kind,
} from '../domain/model'
import { readBlocks, readHeading } from '../domain/parser'
import { scan } from '../domain/resources'
import { Icon } from './Controls'
import { useDesk } from './state'

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: {
      content: 'text*',
      attrs: { kind: { default: 'action' } },
      toDOM: (n) => ['p', { 'data-kind': n.attrs.kind }, 0],
    },
    text: { inline: true },
  },
  marks: {
    strong: { toDOM: () => ['strong', 0] },
    em: { toDOM: () => ['em', 0] },
    underline: { toDOM: () => ['u', 0] },
  },
})
const typeKeys = Object.keys(kinds) as Kind[]
const setKind =
  (kind: Kind): Command =>
  (state, send) => {
    const { $from } = state.selection
    if (!$from.depth) return false
    send?.(state.tr.setNodeMarkup($from.before(), undefined, { kind }))
    return true
  }
const cycle =
  (step: number): Command =>
  (s, send) => {
    const pos = typeKeys.indexOf(s.selection.$from.parent.attrs.kind)
    return setKind(typeKeys[(pos + step + typeKeys.length) % typeKeys.length])(s, send)
  }
const split = splitBlockAs((node, end) => {
  const current = node.attrs.kind
  return {
    type: schema.nodes.paragraph,
    attrs: { kind: !end ? current : current === 'cue' || current === 'aside' ? 'dialogue' : 'action' },
  }
})
const bold = toggleMark(schema.marks.strong)
const italic = toggleMark(schema.marks.em)
const underline = toggleMark(schema.marks.underline)
const plugins = () => [
  history(),
  keymap({
    'Mod-z': undo,
    'Mod-y': redo,
    'Mod-Shift-z': redo,
    'Mod-b': bold,
    'Mod-i': italic,
    'Mod-u': underline,
    Tab: cycle(1),
    'Shift-Tab': cycle(-1),
    Enter: split,
  }),
  keymap(baseKeymap),
]
function decor(hidden: string[], enabled: boolean) {
  return (state: EditorState) => {
    if (!enabled) return null
    const ranges: Decoration[] = []
    state.doc.forEach((node, pos) => {
      if (!['action', 'insert'].includes(node.attrs.kind)) return
      for (const h of scan(node.textContent)) {
        if (!hidden.includes(itemKey(h)))
          ranges.push(
            Decoration.inline(pos + 1 + h.start, pos + 1 + h.end, {
              class: 'mention',
              title: h.cat + ' · ' + h.name,
              'data-cat': h.cat,
            }),
          )
      }
    })
    return DecorationSet.create(state.doc, ranges)
  }
}
export function Script() {
  const { p, scene, index, patch, go, change, show, side, zoom, scale, highlight, focused, focus } = useDesk()
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const [cursor, track] = useState<EditorState>()
  useLayoutEffect(() => {
    const state = EditorState.create({
      doc: schema.nodeFromJSON({ type: 'doc', content: scene.blocks }),
      plugins: plugins(),
    })
    const editor = new EditorView(host.current!, {
      state,
      attributes: {
        role: 'textbox',
        'aria-label': 'Текст сцены',
        'aria-multiline': 'true',
        spellcheck: 'false',
      },
      decorations: decor(scene.hidden, highlight),
      clipboardTextParser(text) {
        if (!/[\n\r]/.test(text)) return new Slice(Fragment.from(schema.text(text)), 0, 0)
        const blocks = readBlocks(text.split(/\r\n?|\n/))
        return new Slice(Fragment.fromArray(blocks.map((b) => schema.nodeFromJSON(b))), 1, 1)
      },
      handleDOMEvents: {
        paste(v, event) {
          const text = event.clipboardData?.getData('text/plain')
          if (!text) return false
          event.preventDefault()
          v.pasteText(text, event)
          return true
        },
      },
      dispatchTransaction(tr) {
        const next = editor.state.apply(tr)
        editor.updateState(next)
        track(next)
        if (tr.docChanged) change({ blocks: next.doc.toJSON().content as Block[] })
      },
    })
    view.current = editor
    track(state)
    return () => {
      editor.destroy()
      view.current = null
    }
  }, [scene.id])
  useLayoutEffect(() => {
    view.current?.setProps({ decorations: decor(scene.hidden, highlight) })
  }, [highlight, scene.hidden])
  function run(command: Command) {
    const v = view.current
    if (!v) return
    command(v.state, v.dispatch, v)
    v.focus()
  }
  function splitScene() {
    const at = view.current?.state.selection.$from.index(0) ?? 0
    if (!at || !scene.blocks[at]) return
    const detected = readHeading(plain(scene.blocks[at]))
    const number = detected?.number || numberFor(p)
    const next = { ...newScene(number), ...detected, number }
    const rest = scene.blocks.slice(at + (detected ? 1 : 0))
    next.blocks = rest.length ? rest : [para('action')]
    const first = { ...scene, blocks: scene.blocks.slice(0, at) }
    patch({ scenes: p.scenes.toSpliced(index, 1, first, next) })
    go(next)
    show('Сцена')
  }
  function active(name: string) {
    if (!cursor) return false
    const { from, to, $from, empty } = cursor.selection
    const mark = schema.marks[name]
    return empty
      ? !!mark.isInSet(cursor.storedMarks || $from.marks())
      : cursor.doc.rangeHasMark(from, to, mark)
  }
  const kind = (cursor?.selection.$from.parent.attrs.kind as Kind) || 'action'
  return (
    <section className="script">
      <div className="bar tools">
        <Icon icon={PanelLeft} label="Показать сцены" className="open-left" onClick={() => side('left')} />
        <Icon icon={Undo2} label="Отменить ввод" onClick={() => run(undo)} />
        <Icon icon={Redo2} label="Повторить ввод" onClick={() => run(redo)} />
        <i />
        <label className="pick">
          {kinds[kind]} <ChevronDown />
          <select
            aria-label="Тип абзаца"
            value={kind}
            onChange={(e) =>
              e.target.value === 'split' ? splitScene() : run(setKind(e.target.value as Kind))
            }
          >
            {typeKeys.map((k) => (
              <option key={k} value={k}>
                {kinds[k]}
              </option>
            ))}
            <option value="split" disabled={!cursor?.selection.$from.index(0)}>
              Начать сцену с этого абзаца
            </option>
          </select>
        </label>
        <i />
        <Icon icon={Bold} label="Полужирный" aria-pressed={active('strong')} onClick={() => run(bold)} />
        <Icon icon={Italic} label="Курсив" aria-pressed={active('em')} onClick={() => run(italic)} />
        <Icon
          icon={Underline}
          label="Подчёркнутый"
          aria-pressed={active('underline')}
          onClick={() => run(underline)}
        />
        <label className="pick percent">
          {zoom}% <ChevronDown />
          <select aria-label="Масштаб" value={zoom} onChange={(e) => scale(+e.target.value)}>
            {[75, 90, 100, 110, 125, 150].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        <Icon
          label={focused ? 'Вернуть панели' : 'Режим фокуса'}
          className="expand"
          icon={focused ? Minimize : Maximize}
          onClick={() => focus(!focused)}
        />
        <Icon
          icon={PanelRight}
          label="Показать разбор"
          className="open-right"
          onClick={() => side('right')}
        />
      </div>
      <div className="desk">
        <article className="paper" style={{ '--zoom': zoom / 100 } as CSSProperties}>
          <button className="slug" title="Изменить заголовок" onClick={() => show('Сцена')}>
            {heading(scene, p)}
            {!scene.location && ' УКАЖИТЕ МЕСТО'}
          </button>
          <div
            ref={host}
            className="typewriter"
            onClick={(e) => {
              if (e.target === host.current) view.current?.focus()
            }}
          />
        </article>
      </div>
    </section>
  )
}
