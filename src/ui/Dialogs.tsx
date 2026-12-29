import { useEffect, useMemo, useRef, useState } from 'react'
import { X, Trash2, FileText, Upload, ArrowRight } from 'lucide-react'
import {
  cats,
  codes,
  create,
  itemKey,
  newScene,
  numberFor,
  places,
  type Category,
  type Project,
  type Place,
} from '../domain/model'
import { parse } from '../domain/parser'
import { clock } from '../domain/export'
import { analyse, canonical } from '../domain/resources'
import { download, library, loadFile, remove } from '../io'
import { Icon } from './Controls'
import { useDesk } from './state'

function Import() {
  const { leave, switchTo } = useDesk()
  const [title, rename] = useState('')
  const [source, paste] = useState('')
  const [saved, restore] = useState<Project>()
  const [error, fail] = useState('')
  const [pending, wait] = useState(false)
  const [mode, setMode] = useState<Project['mode']>('Кинофильм')
  const [profile, setProfile] = useState<Project['profile']>('НАТ / ИНТ')
  async function read(f?: File) {
    if (!f) return
    wait(true)
    fail('')
    try {
      const result = await loadFile(f)
      if (typeof result === 'string') {
        if (!result.trim()) throw Error('Файл не содержит текста.')
        paste(result)
        restore(undefined)
        rename(f.name.replace(/\.[^.]+$/, ''))
      } else {
        restore(result)
        rename(result.title)
      }
    } catch (e) {
      fail(
        e instanceof SyntaxError ? 'Ошибка чтения JSON.' : e instanceof Error ? e.message : 'Ошибка импорта.',
      )
    } finally {
      wait(false)
    }
  }
  const preview = useMemo(
    () => saved || (source.trim() && source.length <= 1000000 ? parse(source, 'Черновик') : null),
    [source, saved],
  )
  const stats = useMemo(
    () => preview && analyse({ ...preview, profile: saved?.profile ?? profile }),
    [preview, saved, profile],
  )
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (!preview || pending || error) return
        leave(() =>
          switchTo({
            ...preview,
            title: title.trim() || 'Новый сценарий',
            mode: saved?.mode ?? mode,
            profile: saved?.profile ?? profile,
          }),
        )
      }}
    >
      <label className="upload">
        <Upload /> Выбрать файл <small>DOCX, TXT, Fountain, JSON Дубля</small>
        <input
          aria-label="Файл сценария"
          type="file"
          accept=".txt,.docx,.fountain,.md,.json"
          onChange={(e) => {
            read(e.currentTarget.files?.[0])
            e.target.value = ''
          }}
          disabled={pending}
        />
      </label>
      <label>
        Название проекта
        <input value={title} onChange={(e) => rename(e.target.value)} placeholder="Новый сценарий" />
      </label>
      {!saved && (
        <>
          <div className="pair">
            <label>
              Вид проекта
              <select
                aria-label="Вид проекта"
                value={mode}
                onChange={(e) => setMode(e.target.value as Project['mode'])}
              >
                <option>Кинофильм</option>
                <option>Телепрограмма</option>
              </select>
            </label>
            <label>
              Заголовки
              <select
                aria-label="Заголовки"
                value={profile}
                onChange={(e) => setProfile(e.target.value as Project['profile'])}
              >
                {Object.keys(codes).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Или вставьте текст
            <textarea
              rows={7}
              placeholder={'1. НАТ. НАБЕРЕЖНАЯ — УТРО\n\nЕГОР СМИРНОВ\nЯ успел?'}
              value={source}
              onChange={(e) => {
                paste(e.target.value)
                fail('')
              }}
            />
          </label>
        </>
      )}
      {pending ? (
        <p>Читаю файл…</p>
      ) : error ? (
        <p role="alert" className="danger">
          {error}
        </p>
      ) : source.length > 1000000 && !saved ? (
        <p className="danger">Текст превышает 1 млн знаков.</p>
      ) : (
        preview &&
        stats && (
          <div className="summary">
            Сцен — {preview.scenes.length} · Ресурсов — {stats.records.length} · На проверку —{' '}
            {stats.issues.length}
            {!preview.scenes[0].raw && !saved && (
              <p>Заголовки не найдены. Весь текст будет помещён в одну сцену.</p>
            )}
            {preview.intro.trim() && <p>Текст до первой сцены будет сохранён во вступлении проекта.</p>}
          </div>
        )
      )}
      <small>Откроется отдельный проект в этом браузере. Текущий останется в списке проектов.</small>
      <button className="solid" disabled={!preview || pending || !!error}>
        {saved ? 'Восстановить копию' : 'Импортировать'}
      </button>
    </form>
  )
}
function Config({ fresh }: { fresh: boolean }) {
  const { p, patch, switchTo, show, highlight, setHighlight, leave } = useDesk()
  const [title, rename] = useState(fresh ? '' : p.title)
  const [mode, choose] = useState(fresh ? 'Кинофильм' : p.mode)
  const [profile, format] = useState(p.profile)
  const [intro, write] = useState(fresh ? '' : p.intro)
  const [lights, light] = useState(highlight)
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = { title: title.trim(), mode: mode as Project['mode'], profile, intro }
        if (fresh)
          leave(() => {
            switchTo({ ...create(fields.title), ...fields })
            show('Сцена')
          })
        else {
          patch({
            ...fields,
            ...(profile !== p.profile ? { scenes: p.scenes.map((s) => ({ ...s, confirmed: false })) } : {}),
          })
          setHighlight(lights)
          show(undefined)
        }
      }}
    >
      <label>
        Название проекта
        <input
          autoFocus
          required
          value={title}
          onChange={(e) => rename(e.target.value)}
          placeholder="Название фильма или передачи"
        />
      </label>
      <label>
        Вид проекта
        <select
          aria-label="Вид проекта"
          value={mode}
          onChange={(e) => choose(e.target.value as Project['mode'])}
        >
          <option>Кинофильм</option>
          <option>Телепрограмма</option>
        </select>
      </label>
      <label>
        Формат заголовков
        <select
          aria-label="Формат заголовков"
          value={profile}
          onChange={(e) => format(e.target.value as Project['profile'])}
        >
          {Object.keys(codes).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      {!fresh && (
        <>
          <label>
            Вступление перед первой сценой
            <textarea value={intro} onChange={(e) => write(e.target.value)} rows={3} />
          </label>
          <label className="check">
            <input type="checkbox" checked={lights} onChange={(e) => light(e.target.checked)} />
            Подчёркивать ресурсы при работе в редакторе
          </label>
        </>
      )}
      <button className="solid" disabled={!title.trim()}>
        {fresh ? 'Создать проект' : 'Сохранить'}
      </button>
    </form>
  )
}
function EditScene({ fresh }: { fresh: boolean }) {
  const { p, scene, show, go, patch, change, index } = useDesk()
  const [draft, set] = useState(() => (fresh ? newScene(numberFor(p)) : scene))
  const [length, enterLength] = useState(draft.duration ? clock(draft.duration) : '')
  const { number, location, time, place } = draft
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        const parts = length.split(':').map(Number)
        const values = {
          duration: length ? parts[0] * 60 + parts[1] : 0,
          number: number.trim(),
          location: location.trim(),
          time: time.trim(),
          place,
          confirmed: true,
        }
        if (fresh) {
          const s = { ...draft, ...values }
          patch({ scenes: p.scenes.toSpliced(index + 1, 0, s) })
          go(s)
        } else {
          change(values)
          show(undefined)
        }
      }}
    >
      {draft.raw && (
        <small>
          {draft.line ? 'Строка ' + draft.line + ' исходника' : 'Заголовок из абзаца'}
          <br />
          {draft.raw}
        </small>
      )}
      <div className="pair">
        <label>
          Номер
          <input required value={number} onChange={(e) => set({ ...draft, number: e.target.value })} />
        </label>
        <label>
          Тип площадки
          <select
            aria-label="Тип площадки"
            value={place}
            onChange={(e) => set({ ...draft, place: e.target.value as Place })}
          >
            {Object.entries(places).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Место действия
        <input
          autoFocus
          value={location}
          placeholder="Название локации"
          onChange={(e) => set({ ...draft, location: e.target.value })}
        />
      </label>
      <label>
        Время действия
        <input
          value={time}
          list="times"
          placeholder="День, ночь или свой вариант"
          onChange={(e) => set({ ...draft, time: e.target.value })}
        />
      </label>
      <datalist id="times">
        {['Утро', 'День', 'Вечер', 'Ночь', 'Рассвет', 'Закат'].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </datalist>
      {p.mode === 'Телепрограмма' && (
        <label>
          Длительность блока (минуты и секунды)
          <input
            placeholder="02:30"
            pattern="[0-9]{1,4}:[0-5][0-9]"
            title="Например, 02:30"
            value={length}
            onChange={(e) => enterLength(e.target.value)}
          />
        </label>
      )}
      <small>
        {fresh ? 'Новая сцена будет вставлена после текущей. ' : ''}При перестановке сцен их номера
        сохраняются.
      </small>
      <button className="solid" disabled={!number.trim()}>
        {fresh ? 'Добавить сцену' : 'Сохранить'}
      </button>
    </form>
  )
}
function EditItem({ fresh }: { fresh: boolean }) {
  const { p, scene, items, show, mark, change } = useDesk()
  const source = !fresh && mark ? items.find((i) => itemKey(i) === itemKey(mark)) : undefined
  const [name, rename] = useState(source?.name || '')
  const [cat, choose] = useState<Category>(source?.cat || 'Реквизит')
  function apply(drop: boolean) {
    const item = { name: name.trim(), cat }
    const hidden = new Set(scene.hidden)
    if (source && !source.manual) hidden.add(itemKey(source))
    const manual = scene.manual.filter((i) => {
      const effective = i.cat === 'Персонажи' ? { ...i, name: canonical(i.name, p.decisions) } : i
      return (!source || itemKey(effective) !== itemKey(source)) && (drop || itemKey(i) !== itemKey(item))
    })
    if (!drop) {
      manual.push(item)
    }
    change({ manual, hidden: [...hidden] })
    show(undefined)
  }
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        apply(false)
      }}
    >
      {source && (
        <small>
          {source.manual ? 'Добавлено вручную' : 'Найдено в тексте'}
          {!source.manual && <blockquote>{source.evidence}</blockquote>}
        </small>
      )}
      <label>
        Название
        <input autoFocus value={name} onChange={(e) => rename(e.target.value)} required />
      </label>
      <label>
        Категория
        <select aria-label="Категория" value={cat} onChange={(e) => choose(e.target.value as Category)}>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <small>Изменения коснутся ведомости сцены {scene.number}. Текст сценария сохранится.</small>
      <div className="row">
        {source && (
          <button type="button" className="danger" onClick={() => apply(true)}>
            <Trash2 />
            Убрать из сцены
          </button>
        )}
        <button className="solid" disabled={!name.trim()}>
          Сохранить
        </button>
      </div>
    </form>
  )
}
function Projects() {
  const { p, open, show, leave } = useDesk()
  const [list, fill] = useState<Project[]>()
  const [error, fail] = useState(false)
  useEffect(() => {
    library()
      .then(fill)
      .catch(() => fail(true))
  }, [])
  return (
    <div className="fields">
      <small>
        Проекты хранятся на этом устройстве в текущем браузере. Сохраните копию JSON перед очисткой данных
        сайта.
      </small>
      {!list && (error ? 'Нет доступа к проектам.' : 'Загрузка…')}
      {list?.map((i) => (
        <div className="row" key={i.id}>
          <button onClick={() => (i.id === p.id ? show(undefined) : leave(() => open(i.id)))}>
            <FileText />
            {i.title} · {i.scenes.length} сц.{i.id === p.id ? ' · открыт' : <ArrowRight />}
          </button>
          {i.id !== p.id && (
            <Icon
              label={'Удалить ' + i.title}
              icon={Trash2}
              className="danger"
              onClick={async () => {
                if (
                  confirm(
                    'Удалить проект «' + i.title + '» из этого браузера без возможности восстановления?',
                  )
                ) {
                  try {
                    await remove(i.id)
                    fill(await library())
                  } catch {
                    alert('Не удалось удалить проект.')
                  }
                }
              }}
            />
          )}
        </div>
      ))}
      <button className="solid" onClick={() => show('Новый проект')}>
        Новый проект
      </button>
    </div>
  )
}
export function Dialogs() {
  const { p, scene, index, modal, show, go, patch } = useDesk()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      aria-labelledby="dialog-title"
      ref={ref}
      onCancel={() => show(undefined)}
      onClick={(e) => {
        if (e.target === ref.current) show(undefined)
      }}
    >
      <div className="dialog-body">
        <div className="row">
          <h2 id="dialog-title">{modal}</h2>
          <Icon label="Закрыть" icon={X} onClick={() => show(undefined)} />
        </div>
        {modal === 'Импорт' ? (
          <Import />
        ) : modal === 'Настройки' || modal === 'Новый проект' ? (
          <Config fresh={modal === 'Новый проект'} />
        ) : modal === 'Добавить сцену' || modal === 'Сцена' ? (
          <EditScene fresh={modal === 'Добавить сцену'} />
        ) : modal === 'Ресурс' || modal === 'Добавить ресурс' ? (
          <EditItem fresh={modal === 'Добавить ресурс'} />
        ) : modal === 'Проекты' ? (
          <Projects />
        ) : modal === 'Исходный текст' ? (
          <div className="fields">
            <textarea aria-label="Исходный текст" rows={16} readOnly value={p.source} />
            <button className="solid" onClick={() => download(p.title + ' — исходник.txt', p.source)}>
              Скачать TXT
            </button>
          </div>
        ) : modal === 'Удалить сцену' ? (
          <div className="fields">
            <p>
              Сцена {scene.number} «{scene.location}» и её заметки будут удалены из проекта. Отменить это
              действие нельзя.
            </p>
            <button
              className="outline-btn danger"
              onClick={() => {
                patch({ scenes: p.scenes.filter((s) => s !== scene) })
                go(p.scenes[index + 1] ?? p.scenes[index - 1])
              }}
            >
              Удалить сцену
            </button>
          </div>
        ) : (
          <div className="fields">
            <p>
              Нажмите на заголовок листа, чтобы исправить место, время или номер. Перетащите сцену в списке
              для изменения порядка.
            </p>
            <p>
              <b>Tab</b> переключает тип абзаца. <b>Shift + Tab</b> возвращает предыдущий тип. После имени и
              ремарки <b>Enter</b> начнёт реплику. Кнопки отмены и повтора действуют на текущий текст до
              выхода из сцены.
            </p>
            <p>
              Для пропущенной границы поставьте курсор в нужный абзац и выберите «Начать сцену с этого абзаца»
              в списке типов. Ручные назначения и заметки останутся у первой сцены.
            </p>
            <p>
              Нажмите на ресурс в разборе для проверки источника. Вкладка «Проверка» поможет согласовать
              варианты имён. Для резервной копии используйте «Экспорт» → «Проект JSON».
            </p>
          </div>
        )}
      </div>
    </dialog>
  )
}
