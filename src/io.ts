import { createStore, get, del, values, update } from 'idb-keyval'
import { demo } from './domain/demo'
import { type Project } from './domain/model'
import { readProject } from './domain/catalog'

const db = createStore('dubl-editor-1', 'scripts')
type Entry = { project: Project; selected: string; version: string }
export async function library() {
  return (await values<Entry>(db)).map((v) => readProject(v.project))
}
export async function openProject(id?: string) {
  const entry = await get<Entry>(id || localStorage.getItem('dubl:last') || '', db)
  if (entry) return { ...entry, project: readProject(entry.project) }
  const p = demo()
  return { project: p, selected: p.scenes[2].id, version: '' }
}
export async function save(p: Project, selected: string, expected: string) {
  const version = crypto.randomUUID()
  await update<Entry>(
    p.id,
    (old) => {
      if ((old?.version || '') !== expected) throw Error('conflict')
      return { version, project: p, selected }
    },
    db,
  )
  localStorage.setItem('dubl:last', p.id)
  return version
}
export const selectProject = (id: string) => localStorage.setItem('dubl:last', id)
export const remove = async (id: string) => {
  await del(id, db)
}
export async function loadFile(file: File) {
  const limit = /\.json$/i.test(file.name) ? 96 : 12
  if (file.size > limit * 1024 * 1024) throw Error('Размер файла превышает ' + limit + ' МБ.')
  const buffer = new Uint8Array(await file.arrayBuffer())
  if (/\.json$/i.test(file.name)) {
    const raw = JSON.parse(new TextDecoder().decode(buffer))
    try {
      const p = readProject(raw)
      return { ...p, id: crypto.randomUUID() }
    } catch {
      throw Error('Это не резервная копия проекта.')
    }
  }
  if (/\.docx$/i.test(file.name)) {
    const { unzipSync, strFromU8 } = await import('fflate')
    const xml = unzipSync(buffer, {
      filter: (f) => f.name === 'word/document.xml' && f.originalSize < 16000000,
    })['word/document.xml']
    if (!xml) throw Error('Не удалось найти текст DOCX или документ слишком велик.')
    const raw = strFromU8(xml)
    if (/<!DOCTYPE/i.test(raw)) throw Error('Неподдерживаемая структура документа.')
    const doc = new DOMParser().parseFromString(raw, 'application/xml')
    const ns = doc.documentElement.namespaceURI
    if (doc.documentElement.localName !== 'document' || !ns) throw Error('Повреждённый DOCX.')
    return [...doc.getElementsByTagNameNS(ns, 'p')]
      .map((el) =>
        [...el.getElementsByTagNameNS(ns, '*')]
          .map((n) => {
            if (n.localName === 't') return n.textContent
            if (n.localName === 'br' || n.localName === 'cr') return '\n'
            return n.localName === 'tab' ? '\t' : ''
          })
          .join(''),
      )
      .join('\n')
  }
  if (!/\.(txt|fountain|md)$/i.test(file.name)) throw Error('Выберите TXT, Fountain, DOCX или JSON проекта.')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1251').decode(buffer)
  }
}
export function download(name: string, body: string | Blob, mime = 'text/plain') {
  const a = document.createElement('a')
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.href = URL.createObjectURL(new Blob([body], { type: mime + ';charset=utf-8' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
export const backup = (p: Project) => download(p.title + '.dubl.json', JSON.stringify(p), 'application/json')
