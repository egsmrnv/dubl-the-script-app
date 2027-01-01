import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { Project, Scene, Item } from '../domain/model'
import { analyse } from '../domain/resources'
import { syncCatalog } from '../domain/catalog'
import { backup, openProject, save, selectProject } from '../io'

export type View = 'Сценарий' | 'Ресурсы' | 'Статистика' | 'Проверка'
const viewPath: Record<View, string> = {
  Сценарий: 'script',
  Ресурсы: 'resources',
  Статистика: 'stats',
  Проверка: 'review',
}
export function viewFromHash(hash = location.hash): View {
  if (hash.startsWith('#/resources')) return 'Ресурсы'
  if (hash.startsWith('#/stats') || hash.startsWith('#/plan')) return 'Статистика'
  if (hash.startsWith('#/review')) return 'Проверка'
  return 'Сценарий'
}
export function writeViewHash(view: View) {
  const path = viewPath[view]
  const current = location.hash
  if (view === 'Ресурсы' && current.startsWith('#/resources')) return
  if (view === 'Статистика' && (current.startsWith('#/stats') || current.startsWith('#/plan'))) return
  if (view === 'Проверка' && current.startsWith('#/review')) return
  const next = '#/' + path
  if (current !== next) history.replaceState(null, '', next)
}
export type Modal =
  | 'Сценарные дни'
  | 'Титульный лист'
  | 'Предпросмотр'
  | 'Импорт'
  | 'Новый проект'
  | 'Настройки'
  | 'Сцена'
  | 'Добавить сцену'
  | 'Добавить ресурс'
  | 'Ресурс'
  | 'Проекты'
  | 'Исходный текст'
  | 'Удалить сцену'
  | 'Справка'
export function useWorkspace(
  start: { project: Project; version: string; selected: string },
  failure: boolean,
) {
  const [p, setProject] = useState(() => syncCatalog(start.project))
  const [selected, setSelected] = useState(start.selected)
  const [view, setViewState] = useState<View>(viewFromHash)
  function setView(next: View) {
    setViewState(next)
    writeViewHash(next)
  }
  const [modal, show] = useState<Modal>()
  const [drawer, side] = useState<'left' | 'right'>()
  const [focused, focus] = useState(false)
  const [mark, setMark] = useState<Item>()
  const [zoom, scale] = useState(100)
  const [highlight, setHighlight] = useState(false)
  const [error, fail] = useState(failure ? 'Локальное хранилище недоступно' : '')
  const [stored, ack] = useState(start.version ? { p, selected } : null)
  const busy = !error && (stored?.p !== p || stored.selected !== selected)
  const [notes, note] = useState(false)
  const [query, search] = useState('')
  const [editorRevision, remount] = useState(0)
  const [previous, remember] = useState<{ before: Scene[]; after: Scene[] }>()
  function replaceScenes(scenes: Scene[]) {
    remember({ before: p.scenes, after: scenes })
    patch({ scenes })
  }
  const undoBatch =
    previous && p.scenes === previous.after
      ? () => {
          if (previous.before[index]?.blocks !== scene.blocks) remount((n) => n + 1)
          patch({ scenes: previous.before })
          remember(undefined)
        }
      : undefined
  useEffect(() => {
    if (previous && previous.after !== p.scenes) remember(undefined)
  }, [previous, p.scenes])
  const [toast, say] = useState('')
  const version = useRef(start.version)
  const last = useRef<{ p: Project; selected: string } | null>(start.version ? { p, selected } : null)
  const serial = useRef(Promise.resolve())
  const scene = p.scenes.find((s) => s.id === selected) ?? p.scenes[0]
  const index = p.scenes.indexOf(scene)
  const data = useMemo(() => analyse(p), [p.scenes, p.decisions, p.scanCats, p.catalog, p.characters])
  const items = data.byScene.get(scene.id)!
  function patch(changes: Partial<Project>) {
    setProject((now) => syncCatalog({ ...now, ...changes }))
  }
  function edit(target: Scene, changes: Partial<Scene>) {
    setProject((now) =>
      syncCatalog({
        ...now,
        scenes: now.scenes.map((s) => (s.id === target.id ? { ...s, ...changes } : s)),
      }),
    )
  }
  function change(changes: Partial<Scene>) {
    edit(scene, changes)
  }
  function go(s: Scene) {
    setSelected(s.id)
    setViewState('Сценарий')
    writeViewHash('Сценарий')
    side(undefined)
    show(undefined)
  }
  function move(from: number, to: number) {
    if (to < 0 || to >= p.scenes.length || from < 0 || from === to) return
    const next = [...p.scenes]
    next.splice(to, 0, ...next.splice(from, 1))
    patch({ scenes: next })
  }
  function switchTo(project: Project, id = project.scenes[0].id, v = '') {
    const ready = syncCatalog(project)
    version.current = v
    last.current = v ? { p: ready, selected: id } : null
    setProject(ready)
    setSelected(id)
    setViewState('Сценарий')
    writeViewHash('Сценарий')
    show(undefined)
    note(false)
    side(undefined)
    search('')
    focus(false)
    fail('')
    ack(last.current)
    try {
      selectProject(project.id)
    } catch {
      fail('Локальное хранилище недоступно')
    }
  }
  async function open(id: string) {
    try {
      await serial.current
      const entry = await openProject(id)
      if (entry.project.id !== id) throw Error()
      switchTo(entry.project, entry.selected, entry.version)
    } catch {
      say('Не удалось открыть проект. Проверьте доступ к данным браузера.')
    }
  }
  useEffect(() => {
    if (error || (last.current?.p === p && last.current.selected === selected)) return
    // Coalesce rapid input on large manuscripts before cloning an IndexedDB entry.
    function enqueue() {
      const pending = { p, selected }
      last.current = pending
      const ref = version.current
      serial.current = serial.current.then(async () => {
        if (last.current !== pending) return
        try {
          const v = await save(p, selected, version.current || ref)
          if (last.current?.p.id === p.id) version.current = v
          if (last.current === pending) ack(pending)
        } catch (e) {
          if (last.current?.p.id === p.id)
            fail(
              e instanceof Error && e.message === 'conflict'
                ? 'Другая вкладка изменила проект'
                : 'Нет доступа или места для сохранения',
            )
        }
      })
    }
    if (p.scenes.length < 100 || !last.current || last.current.selected !== selected) {
      enqueue()
      return
    }
    const timer = setTimeout(enqueue, 240)
    return () => clearTimeout(timer)
  }, [p, selected, error])
  useEffect(() => {
    if (!busy && !error) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy, error])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => say(''), 4000)
    return () => clearTimeout(t)
  }, [toast])
  useEffect(() => {
    const sync = () => setViewState(viewFromHash())
    window.addEventListener('hashchange', sync)
    if (!location.hash) writeViewHash(view)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  function leave(action: () => void) {
    if (busy) {
      say('Идёт сохранение. Повторите через секунду.')
      return
    }
    if (error) {
      if (!confirm('Сохранить копию JSON и перейти к другому проекту? Изменения не записаны в браузер.'))
        return
      backup(p)
    }
    action()
  }
  return {
    p,
    scene,
    index,
    data,
    items,
    view,
    setView,
    modal,
    show,
    drawer,
    side,
    focused,
    focus,
    mark,
    setMark,
    zoom,
    scale,
    highlight,
    setHighlight,
    error,
    busy,
    notes,
    note,
    query,
    search,
    toast,
    say,
    replaceScenes,
    undoBatch,
    editorRevision,
    patch,
    edit,
    change,
    go,
    move,
    switchTo,
    open,
    leave,
  }
}
export const Context = createContext<ReturnType<typeof useWorkspace> | null>(null)
export const useDesk = () => useContext(Context)!
