import { loadLexicon } from './lexicon'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  Layers,
  ChevronDown,
  FileText,
  Folder,
  CheckCircle2,
  Upload,
  Download,
  Check,
  Plus,
  Settings,
  FolderOpen,
  HelpCircle,
  Printer,
  FileJson,
  FileSpreadsheet,
  History,
} from 'lucide-react'
import 'prosemirror-view/style/prosemirror.css'
import './style.css'
import { demo } from './domain/demo'
import { plain, type Project } from './domain/model'
import { Pages, Preview, saveWord } from './ui/Pages'
import { screenplay, csv, rundown } from './domain/export'
import { openProject, download, backup } from './io'
import { useWorkspace, Context, useDesk, type View } from './ui/state'
import { Menu } from './ui/Controls'
import { Outline, Inspector } from './ui/Panels'
import { Script } from './ui/Script'
import { Resources, Review } from './ui/Reports'
import { Dialogs } from './ui/Dialogs'

const tabs = { Сценарий: FileText, Ресурсы: Folder, Проверка: CheckCircle2 }
function Header() {
  const { p, data, setView, view, show, side, focus } = useDesk()
  return (
    <header>
      <div className="brand">
        <img src="./clapper.svg" alt="" />
        Дубль
      </div>
      <Menu
        label="Меню проекта"
        align="left"
        cls="project-btn"
        button={
          <>
            <span>{p.title}</span>
            <ChevronDown />
          </>
        }
      >
        <button onClick={() => show('Проекты')}>
          <FolderOpen />
          Проекты
        </button>
        <button onClick={() => show('Новый проект')}>
          <Plus />
          Новый проект
        </button>
        <button onClick={() => show('Сценарные дни')}>
          <Layers />
          Сценарные дни
        </button>
        <button onClick={() => show('Титульный лист')}>
          <FileText />
          Титульный лист
        </button>
        <button onClick={() => show('Настройки')}>
          <Settings />
          Настройки
        </button>
        {p.source && (
          <button onClick={() => show('Исходный текст')}>
            <History />
            Исходный текст
          </button>
        )}
        <button onClick={() => show('Справка')}>
          <HelpCircle />
          Справка
        </button>
      </Menu>
      <nav>
        {(Object.keys(tabs) as View[]).map((tab) => {
          const Symbol = tabs[tab]
          return (
            <button
              key={tab}
              aria-current={view === tab}
              onClick={() => {
                setView(tab)
                side(undefined)
                focus(false)
              }}
            >
              <Symbol />
              {tab}
              {tab === 'Проверка' && !!data.issues.length && (
                <span className="badge">{data.issues.length}</span>
              )}
            </button>
          )
        })}
      </nav>
      <div className="file-actions">
        <button className="outline-btn" aria-label="Импорт" title="Импорт" onClick={() => show('Импорт')}>
          <Upload />
          <span>Импорт</span>
        </button>
        <Menu
          label="Экспорт"
          cls="solid"
          button={
            <>
              <Download />
              <span>Экспорт</span>
              <ChevronDown />
            </>
          }
        >
          <button onClick={() => show('Предпросмотр')}>
            <FileText />
            Предпросмотр
          </button>
          <button onClick={() => saveWord(p)}>
            <Download />
            Сценарий DOCX
          </button>
          <button onClick={() => download(p.title + '.txt', screenplay(p))}>
            <FileText />
            Сценарий TXT
          </button>
          <button onClick={() => saveWord(p, true)}>
            <Download />
            Рабочий сценарий DOCX
          </button>
          <button onClick={() => download(p.title + ' — рабочий сценарий.txt', screenplay(p, true))}>
            <FileText />
            Рабочий сценарий TXT
          </button>
          <button onClick={() => window.print()}>
            <Printer />
            Печать / PDF
          </button>
          <button onClick={() => download(p.title + '.csv', csv(data), 'text/csv')}>
            <FileSpreadsheet />
            Ведомость CSV
          </button>
          {p.mode === 'Телепрограмма' && (
            <button onClick={() => download(p.title + ' — план.csv', rundown(p), 'text/csv')}>
              <FileSpreadsheet />
              План выпуска CSV
            </button>
          )}
          <button onClick={() => backup(p)}>
            <FileJson />
            Проект JSON
          </button>
        </Menu>
      </div>
    </header>
  )
}
function App({
  start,
  failure = false,
}: {
  start: { project: Project; selected: string; version: string }
  failure?: boolean
}) {
  const w = useWorkspace(start, failure)
  const { p, scene, index, view, focused, drawer, side, modal, focus, error, busy, toast } = w
  useEffect(() => {
    document.title = p.title + ' — Дубль'
  }, [p.title])
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !modal) {
        if (drawer) side(undefined)
        else focus(false)
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [drawer, modal, side, focus])
  const [printing, print] = useState(false)
  const [workingPreview, setWorkingPreview] = useState(false)
  useEffect(() => {
    if (modal !== 'Предпросмотр') setWorkingPreview(false)
  }, [modal])
  useEffect(() => {
    const before = () => flushSync(() => print(true))
    const after = () => print(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])
  const current = view === 'Сценарий'
  const words = !current
    ? w.data.totalWords
    : scene.blocks
        .map(plain)
        .join(' ')
        .match(/[\p{L}\d]+(?:[-’'][\p{L}\d]+)*/gu)?.length || 0
  return (
    <Context.Provider value={w}>
      <div className={'app' + (focused ? ' focus' : '')}>
        <Header />
        {current ? (
          <main className="workspace">
            {drawer && <div className="backdrop" onClick={() => side(undefined)} />}
            <Outline />
            <Script key={p.id + ':' + scene.id + ':' + w.editorRevision} />
            <Inspector />
          </main>
        ) : view === 'Ресурсы' ? (
          <Resources />
        ) : (
          <Review />
        )}
        {error && (
          <div className="alert" role="alert">
            {error}. Сохраните изменения в файл.<button onClick={() => backup(p)}>Скачать JSON</button>
          </div>
        )}
        <footer>
          {w.undoBatch && (
            <button className="link undo-batch" onClick={w.undoBatch}>
              Отменить правку
            </button>
          )}
          <span>
            {!error && <Check />}
            {error ? 'Не сохранено' : busy ? 'Сохранение…' : 'Сохранено'}
          </span>
          <i />
          {current ? 'Сцена: ' + (index + 1) + ' из ' + p.scenes.length : 'Сцен: ' + p.scenes.length}
          <i />
          Слов: {words}
        </footer>
        {modal === 'Предпросмотр' ? (
          <Preview working={workingPreview} setWorking={setWorkingPreview} />
        ) : (
          modal && <Dialogs key={modal} />
        )}
        {toast && (
          <div className="toast" role="status">
            {toast}
          </div>
        )}
      </div>
      {printing && (
        <div className="print">
          <Pages project={p} working={modal === 'Предпросмотр' && workingPreview} />
        </div>
      )}
    </Context.Provider>
  )
}
const root = createRoot(document.getElementById('root')!)
async function startWorkspace() {
  try {
    const [, start] = await Promise.all([loadLexicon(), openProject().catch(() => null)])
    if (start) root.render(<App start={start} />)
    else {
      const project = demo()
      root.render(<App start={{ project, selected: project.scenes[2].id, version: '' }} failure />)
    }
  } catch {
    root.render(
      <p role="alert">
        Не удалось открыть русский словарь.{' '}
        <button className="link" onClick={startWorkspace}>
          Повторить
        </button>
      </p>,
    )
  }
}
void startWorkspace()
