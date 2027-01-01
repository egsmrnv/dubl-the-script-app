import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Schema, Fragment, Slice } from 'prosemirror-model'
import { EditorState, type Command } from 'prosemirror-state'
import { EditorView, Decoration, DecorationSet } from 'prosemirror-view'
import { baseKeymap, splitBlockAs } from 'prosemirror-commands'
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
  BookOpen,
  FileText,
} from 'lucide-react'
import {
  workingHeading,
  kinds,
  newScene,
  numberFor,
  plain,
  para,
  type Block,
  type Kind,
  type Project,
} from '../domain/model'
import { page, indents, width } from '../domain/layout'
import { readBlocks, readHeading } from '../domain/parser'
import { scan } from '../domain/resources'
import { concealed } from '../domain/catalog'
import { Icon } from './Controls'
import { useDesk } from './state'

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: {
      content: 'text*',
      attrs: { kind: { default: 'action' }, line: { default: 0 }, colon: { default: false } },
      toDOM: (n) => ['p', { 'data-kind': n.attrs.kind }, 0],
    },
    text: { inline: true },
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
const plugins = () => [
  history(),
  keymap({
    'Mod-z': undo,
    'Mod-y': redo,
    'Mod-Shift-z': redo,
    'Mod-b': () => true,
    'Mod-i': () => true,
    'Mod-u': () => true,
    Tab: cycle(1),
    'Shift-Tab': cycle(-1),
    Enter: split,
  }),
  keymap(baseKeymap),
]
function decor(p: Project, hidden: string[], enabled: boolean) {
  return (state: EditorState) => {
    if (!enabled) return null
    const ranges: Decoration[] = []
    const keys = hidden.length ? new Set(hidden) : undefined
    state.doc.forEach((node, pos) => {
      if (!['action', 'insert'].includes(node.attrs.kind)) return
      for (const h of scan(node.textContent)) {
        if (!concealed(p, keys, h))
          ranges.push(
            Decoration.inline(pos + 1 + h.start, pos + 1 + h.end, {
              class: 'mention',
              title: h.cat + ', ' + h.name,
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
      doc: schema.nodeFromJSON({
        type: 'doc',
        content: scene.blocks.map((b) => ({ ...para(b.attrs.kind, plain(b)), attrs: b.attrs })),
      }),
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
      decorations: decor(p, scene.hidden, highlight),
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
  }, [p.id, scene.id])
  useLayoutEffect(() => {
    view.current?.setProps({ decorations: decor(p, scene.hidden, highlight) })
  }, [highlight, scene.hidden, p.catalog, p.characters])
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
    const next = {
      ...newScene(number),
      ...detected,
      number,
      storyDay: detected?.storyDay || (detected?.dayConflict ? '' : scene.storyDay),
    }
    const rest = scene.blocks.slice(at + (detected ? 1 : 0))
    next.blocks = rest.length ? rest : [para('action')]
    const first = { ...scene, blocks: scene.blocks.slice(0, at) }
    patch({ scenes: p.scenes.toSpliced(index, 1, first, next) })
    go(next)
    show('Сцена')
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
        <Icon icon={FileText} label="Титульный лист" onClick={() => show('Титульный лист')} />
        <Icon icon={BookOpen} label="Предпросмотр" onClick={() => show('Предпросмотр')} />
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
        <article
          className="paper"
          style={
            {
              '--zoom': zoom / 100,
              '--paper-left': `${(100 * page.left) / page.width}cqw`,
              '--paper-right': `${(100 * page.right) / page.width}cqw`,
              '--paper-left-mm': page.left + 'mm',
              '--paper-right-mm': page.right + 'mm',
              '--cue-indent': (100 * indents.cue[0]) / width + '%',
              '--aside-left': (100 * indents.aside[0]) / width + '%',
              '--aside-right': (100 * indents.aside[1]) / width + '%',
              '--dialogue-left': (100 * indents.dialogue[0]) / width + '%',
              '--dialogue-right': (100 * indents.dialogue[1]) / width + '%',
            } as CSSProperties
          }
        >
          <button className="slug" title="Изменить заголовок" onClick={() => show('Сцена')}>
            {workingHeading(scene, p.notation)}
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
