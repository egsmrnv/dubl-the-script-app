import { nounOptions, sceneNouns } from '../domain/dictionary'
import { useEffect, useMemo, useRef, useState } from 'react'
import { X, Trash2, FileText, Upload, ArrowRight } from 'lucide-react'
import {
  cats,
  create,
  itemKey,
  newScene,
  numberFor,
  places,
  type Category,
  type Project,
  type Place,
} from '../domain/model'
import { useImport } from './importer'
import { Notation, AssignDays } from './Days'
import { dayValue } from '../domain/days'
import { clock } from '../domain/export'
import { analyse, canonical } from '../domain/resources'
import { hideToken, remember, syncCatalog } from '../domain/catalog'
import { download, library, loadFile, remove } from '../io'
import { Icon } from './Controls'
import { useDesk } from './state'
import { ScanCats } from './ScanCats'

function Import() {
  const { leave, switchTo, setView, p } = useDesk()
  const [review, openReview] = useState(false)
  const [notation, setNotation] = useState(p.notation)
  const [title, rename] = useState('')
  const [source, paste] = useState('')
  const [saved, restore] = useState<Project>()
  const [error, fail] = useState('')
  const [pending, wait] = useState(false)
  const [mode, setMode] = useState<Project['mode']>('Кинофильм')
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
  const { preview, analysing, parseError } = useImport(source, saved)
  const stats = useMemo(() => preview && analyse(preview), [preview])
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (!preview || pending || error || parseError) return
        leave(() => {
          switchTo({
            ...preview,
            title: title.trim() || 'Новый сценарий',
            mode: saved?.mode ?? mode,
            notation: saved?.notation ?? notation,
          })
          if (review) setView('Проверка')
        })
      }}
    >
      <label className="upload">
        <Upload /> Выбрать файл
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
            <Notation value={notation} set={setNotation} />
          </div>
          {source.length >= 50000 ? (
            <div className="excerpt">
              <div className="row">
                <strong>Начало текста, {source.length.toLocaleString('ru-RU')} знаков</strong>
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    paste('')
                    fail('')
                  }}
                >
                  Очистить
                </button>
              </div>
              <pre>{source.slice(0, 600)}…</pre>
            </div>
          ) : (
            <label>
              Или вставьте текст
              <textarea
                rows={7}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text/plain')
                  if (text.length < 50000) return
                  e.preventDefault()
                  const el = e.currentTarget
                  paste(source.slice(0, el.selectionStart) + text + source.slice(el.selectionEnd))
                  fail('')
                }}
                placeholder={
                  '1. НАТ. НАБЕРЕЖНАЯ — УТРО [СД 1]\n\nПоявляется ЕГОР СМИРНОВ.\n\nЕГОР СМИРНОВ\nЯ успел?'
                }
                value={source}
                onChange={(e) => {
                  paste(e.target.value)
                  fail('')
                }}
              />
            </label>
          )}
        </>
      )}
      {pending ? (
        <p>Читаю файл…</p>
      ) : error ? (
        <p role="alert" className="danger">
          {error}
        </p>
      ) : analysing ? (
        <p role="status">Разбираю сцены, имена и ресурсы…</p>
      ) : parseError ? (
        <p role="alert" className="danger">
          {parseError}
        </p>
      ) : (
        preview &&
        stats && (
          <div className="summary">
            <div>Сцен: {preview.scenes.length}</div>
            <div>Ресурсов: {stats.records.length}</div>
            <div>На проверку: {stats.issues.length}</div>
            <div>
              Сцен с указанным днём: {preview.scenes.filter((s) => s.storyDay).length} из{' '}
              {preview.scenes.length}
            </div>
            <details className="import-details">
              <summary>Ресурсы по категориям</summary>
              {['Локации', ...cats].map((cat) => {
                const items = stats.records.filter((r) => r.cat === cat)
                return items.length ? (
                  <div key={cat}>
                    {cat} ({items.length}):{' '}
                    {items
                      .slice(0, 4)
                      .map((i) => i.name)
                      .join(', ')}
                    {items.length > 4 ? '…' : ''}
                  </div>
                ) : null
              })}
            </details>
            {!!stats.issues.length && (
              <details className="import-details">
                <summary>Что проверить</summary>
                {stats.issues.slice(0, 4).map((issue, i) => (
                  <p key={i}>
                    Сцена {issue.scene.number}, {issue.title}
                    <br />
                    {issue.detail}
                  </p>
                ))}
                {stats.issues.length > 4 && <small>Остальные замечания доступны после импорта.</small>}
              </details>
            )}
            {!preview.scenes[0].raw && !saved && (
              <p>Заголовки не найдены. Весь текст будет помещён в одну сцену.</p>
            )}
            {preview.intro.trim() && (
              <p>Вступление сохранится отдельно. Для печати заполните титульный лист.</p>
            )}
          </div>
        )
      )}
      {preview && (
        <label className="check">
          <input type="checkbox" checked={review} onChange={(e) => openReview(e.target.checked)} />
          Перейти к проверке после импорта
        </label>
      )}
      <small>Импорт создаёт отдельный проект. Текущий останется в списке.</small>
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
  const [intro, write] = useState(fresh ? '' : p.intro)
  const [lights, light] = useState(highlight)
  const [notation, setNotation] = useState(p.notation)
  const [scanCats, setScanCats] = useState(p.scanCats)
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        const fields = { title: title.trim(), mode: mode as Project['mode'], intro, notation, scanCats }
        if (fresh)
          leave(() => {
            switchTo({ ...create(fields.title), ...fields })
            show('Сцена')
          })
        else {
          patch(fields)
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
      <Notation value={notation} set={setNotation} />
      <small>В литературном документе остаются НАТ. и ИНТ.</small>
      {!fresh && (
        <>
          <label>
            Вступление из исходника (вне печати)
            <textarea value={intro} onChange={(e) => write(e.target.value)} rows={3} />
          </label>
          <label className="check">
            <input type="checkbox" checked={lights} onChange={(e) => light(e.target.checked)} />
            Подсвечивать ресурсы в редакторе
          </label>
          <ScanCats value={scanCats} onChange={setScanCats} />
        </>
      )}
      <button className="solid" disabled={!title.trim()}>
        {fresh ? 'Создать проект' : 'Сохранить'}
      </button>
    </form>
  )
}
function Cover() {
  const { p, patch, show } = useDesk()
  const [draft, update] = useState(p.cover)
  const [title, rename] = useState(p.title)
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        patch({ title: title.trim(), cover: draft })
        show(undefined)
      }}
    >
      <label>
        Название сценария
        <input required value={title} onChange={(e) => rename(e.target.value)} />
      </label>
      <label>
        Автор сценария
        <input
          value={draft.author}
          onChange={(e) => update({ ...draft, author: e.target.value })}
          placeholder="Имя и фамилия"
        />
      </label>
      <label>
        Источник экранизации
        <input
          value={draft.basis}
          onChange={(e) => update({ ...draft, basis: e.target.value })}
          placeholder="Оригинальный сценарий или источник"
        />
      </label>
      <label>
        Контактная информация
        <textarea
          rows={3}
          value={draft.contacts}
          onChange={(e) => update({ ...draft, contacts: e.target.value })}
          placeholder="Как связаться с автором или агентом"
        />
      </label>
      {p.intro.trim() && (
        <details>
          <summary>Сверить со вступлением из исходника</summary>
          <pre className="source-intro">{p.intro}</pre>
        </details>
      )}
      <small>Эти данные войдут в DOCX и PDF.</small>
      <button className="solid" disabled={!title.trim()}>
        Сохранить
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
          storyDay: dayValue(draft.storyDay),
          dayConflict: draft.storyDay.trim() ? '' : draft.dayConflict,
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
      <label>
        Сценарный день
        <input
          aria-label="Сценарный день"
          placeholder="Не указан"
          value={draft.storyDay}
          onChange={(e) => set({ ...draft, storyDay: e.target.value })}
        />
      </label>
      {draft.dayConflict && (
        <small className="danger">В исходнике разные дни — {draft.dayConflict}. Укажите верный.</small>
      )}
      {draft.storyDay && !dayValue(draft.storyDay) && <small>Пример записи дня — 3 или 12А.</small>}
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
      {fresh && <small>Новая сцена встанет после текущей.</small>}
      <button className="solid" disabled={!number.trim() || (!!draft.storyDay && !dayValue(draft.storyDay))}>
        {fresh ? 'Добавить сцену' : 'Сохранить'}
      </button>
    </form>
  )
}
function EditItem({ fresh }: { fresh: boolean }) {
  const { p, scene, items, show, mark, patch } = useDesk()
  const source = !fresh && mark ? items.find((i) => itemKey(i) === itemKey(mark)) : undefined
  const [name, rename] = useState(source?.name || '')
  const [cat, choose] = useState<Category>(source?.cat || 'Реквизит')
  const nouns = useMemo(() => (fresh ? sceneNouns(scene.blocks, items) : []), [fresh, scene.blocks, items])
  const options = cat === 'Персонажи' ? [] : nounOptions(name)
  function apply(drop: boolean) {
    const item = { name: name.trim(), cat }
    const hidden = new Set(scene.hidden)
    if (source && !source.manual) hidden.add(hideToken(p, source))
    const manual = scene.manual.filter((i) => {
      const effective = i.cat === 'Персонажи' ? { ...i, name: canonical(i.name, p.decisions) } : i
      return (!source || itemKey(effective) !== itemKey(source)) && (drop || itemKey(i) !== itemKey(item))
    })
    if (!drop) {
      manual.push(item)
    }
    const next = {
      ...p,
      scenes: p.scenes.map((s) => (s.id === scene.id ? { ...s, manual, hidden: [...hidden] } : s)),
    }
    patch(syncCatalog(drop ? next : remember(next, item)))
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
          {!!source.line && ', строка ' + source.line}
          {!source.manual && <blockquote>{source.evidence}</blockquote>}
        </small>
      )}
      <label>
        Название
        <input autoFocus value={name} onChange={(e) => rename(e.target.value)} required />
      </label>
      {nouns.length > 0 && cat !== 'Персонажи' && (
        <label>
          Слова из действия
          <select value="" onChange={(e) => rename(e.target.value)}>
            <option value="" disabled>
              Выбрать из текста сцены
            </option>
            {nouns.map((n) => (
              <option key={n.name} value={n.name}>
                {n.name}
                {n.form.toLowerCase() === n.name.toLowerCase() ? '' : ', ' + n.form}
              </option>
            ))}
          </select>
        </label>
      )}
      {!!options.length && (
        <small>
          Начальная форма{' '}
          {options.map((option) => (
            <button className="link" type="button" key={option} onClick={() => rename(option)}>
              {option}
            </button>
          ))}
        </small>
      )}
      <label>
        Категория
        <select aria-label="Категория" value={cat} onChange={(e) => choose(e.target.value as Category)}>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div className="row">
        {source && (
          <button
            type="button"
            className="outline-btn"
            onClick={() => {
              if (confirm('Убрать «' + name.trim() + '» из сцены ' + scene.number + '?')) apply(true)
            }}
          >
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
      <small>Проекты хранятся в этом браузере. Для копии используйте экспорт JSON.</small>
      {!list && (error ? 'Нет доступа к проектам.' : 'Загрузка…')}
      {list?.map((i) => (
        <div className="row" key={i.id}>
          <button onClick={() => (i.id === p.id ? show(undefined) : leave(() => open(i.id)))}>
            <FileText />
            {i.title}, {i.scenes.length} сц.{i.id === p.id ? ', открыт' : <ArrowRight />}
          </button>
          {i.id !== p.id && (
            <Icon
              label={'Удалить ' + i.title}
              icon={Trash2}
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
        {modal === 'Сценарные дни' ? (
          <AssignDays />
        ) : modal === 'Титульный лист' ? (
          <Cover />
        ) : modal === 'Импорт' ? (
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
            <SourceText text={p.source} />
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
              className="outline-btn"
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
            <p>Нажмите заголовок листа, чтобы изменить место, время или номер сцены.</p>
            <p>
              Tab переключает тип абзаца. Shift+Tab возвращает предыдущий. После имени Enter начинает реплику.
            </p>
            <p>
              Чтобы разделить сцену, поставьте курсор в абзац и выберите «Начать сцену с этого абзаца».
            </p>
            <p>Сценарный день задаётся в свойствах сцены или календарём над списком.</p>
            <p>Проверка показывает спорные имена и оформление. Резервная копия: Экспорт, Проект JSON.</p>
          </div>
        )}
      </div>
    </dialog>
  )
}

function SourceText({ text }: { text: string }) {
  const [page, select] = useState(0)
  const pages = useMemo(() => {
    const pages: string[] = []
    for (let i = 0; i < text.length;) {
      let end = Math.min(i + 30000, text.length)
      if (end < text.length) {
        const at = text.lastIndexOf('\n', end)
        if (at > i) end = at + 1
        if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
      }
      pages.push(text.slice(i, end))
      i = end
    }
    return pages
  }, [text])
  return (
    <>
      {pages.length > 1 && (
        <label>
          Фрагмент
          <select value={page} onChange={(e) => select(Number(e.target.value))}>
            {pages.map((t, i) => (
              <option key={i} value={i}>
                {i + 1} из {pages.length}, {t.trim().slice(0, 42)}
              </option>
            ))}
          </select>
        </label>
      )}
      <textarea key={page} aria-label="Исходный текст" rows={16} readOnly value={pages[page] || ''} />
    </>
  )
}
