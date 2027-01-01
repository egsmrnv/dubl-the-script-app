import { useEffect, useRef, useState } from 'react'
import {
  Search,
  Plus,
  TriangleAlert,
  Ellipsis,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  Trash2,
  Pencil,
  X,
  RotateCcw,
} from 'lucide-react'
import { cats, code, places, plain, key, type Category, type Item, type Scene } from '../domain/model'
import { clock } from '../domain/export'
import { DayFilter } from './Days'
import { dayMatch } from '../domain/days'
import { Icon, Menu, Pager } from './Controls'
import { useDesk } from './state'

function sceneMeta(s: Scene, notation: 'ru' | 'en') {
  return [
    code(s, notation) ? code(s, notation) + '.' : 'Площадка не указана',
    s.time || 'Время не указано',
    s.storyDay ? 'СД ' + s.storyDay : 'День не указан',
  ]
}

export function Outline() {
  const { p, scene, show, data, drawer, side, go, move, query, search } = useDesk()
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest' })
  }, [scene.id, drawer])
  const [finding, find] = useState(!!query)
  const [day, filter] = useState('')
  const [page, setPage] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const q = key(query)
  const subset = p.scenes.filter(
    (s) =>
      dayMatch(s, day) &&
      (!q ||
        [s.number, s.location, s.time, s.synopsis, code(s, p.notation)].some((t) => key(t).includes(q)) ||
        s.blocks.some((b) => key(plain(b)).includes(q))),
  )
  const size = 60
  const actual = Math.min(page, Math.max(0, Math.ceil(subset.length / size) - 1))
  useEffect(() => {
    const index = subset.indexOf(scene)
    if (index < 0) {
      filter('')
      search('')
      setPage(Math.floor(p.scenes.indexOf(scene) / size))
    } else setPage(Math.floor(index / size))
  }, [scene.id, scene.storyDay])
  useEffect(() => {
    if (active.current) active.current.scrollIntoView({ block: 'nearest' })
    else list.current?.scrollTo(0, 0)
  }, [actual, day, query])
  return (
    <aside className={'outline ' + (drawer === 'left' ? 'reveal' : '')}>
      <div className="bar">
        {finding ? (
          <>
            <input
              autoFocus
              placeholder="Поиск по сценам"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                setPage(0)
              }}
            />
            <Icon
              label="Закрыть поиск"
              icon={X}
              onClick={() => {
                find(false)
                search('')
              }}
            />
          </>
        ) : (
          <>
            <strong>Сцены</strong>
            <Icon label="Поиск" icon={Search} onClick={() => find(true)} />
            <Icon label="Добавить сцену" icon={Plus} onClick={() => show('Добавить сцену')} />
          </>
        )}
        {drawer && <Icon label="Скрыть сцены" icon={X} onClick={() => side(undefined)} />}
      </div>
      <div className="day-controls">
        <DayFilter
          label="Сценарный день в списке сцен"
          value={day}
          onChange={(v) => {
            filter(v)
            setPage(0)
          }}
        />
        <Icon label="Назначить дни сценам" icon={CalendarDays} onClick={() => show('Сценарные дни')} />
      </div>
      <div className="scene-list" ref={list}>
        {subset.slice(actual * size, actual * size + size).map((s) => (
          <button
            className="scene-row"
            ref={s.id === scene.id ? active : null}
            key={s.id}
            aria-current={s.id === scene.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData('application/x-dubl', s.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              move(
                p.scenes.findIndex((x) => x.id === e.dataTransfer.getData('application/x-dubl')),
                p.scenes.indexOf(s),
              )
            }}
            onClick={() => go(s)}
          >
            <span>{s.number}</span>
            <div>
              <strong>{s.location || 'Без места'}</strong>
              <small className="scene-meta">
                {sceneMeta(s, p.notation).map((part) => (
                  <span key={part}>{part}</span>
                ))}
              </small>
            </div>
            {data.flagged.has(s.id) && <TriangleAlert className="warn" aria-label="Требуется проверка" />}
          </button>
        ))}
        {!subset.length && <p className="muted">Совпадений нет</p>}
      </div>
      <Pager current={actual} count={subset.length} size={size} select={setPage} />
    </aside>
  )
}
function Group({ cat, items }: { cat: Category; items: Item[] }) {
  const { setMark, show } = useDesk()
  const [open, toggle] = useState(true)
  return (
    <div className="group">
      <button className="group-title" aria-expanded={open} onClick={() => toggle(!open)}>
        <strong>{cat}</strong>
        <ChevronDown />
      </button>
      {open &&
        items.map((i) => (
          <button
            key={i.name}
            className="item"
            onClick={() => {
              setMark(i)
              show('Ресурс')
            }}
          >
            {i.name}
          </button>
        ))}
    </div>
  )
}
export function Inspector() {
  const { p, scene: s, index, items, drawer, side, notes, note, show, move, change } = useDesk()
  return (
    <aside className={'inspector ' + (drawer === 'right' ? 'reveal' : '')}>
      <div className="bar">
        <button aria-current={!notes} onClick={() => note(false)}>
          Разбор
        </button>
        <button aria-current={notes} onClick={() => note(true)}>
          Заметки
        </button>
        {drawer && <Icon icon={X} label="Скрыть разбор" onClick={() => side(undefined)} />}
      </div>
      <div className="insides">
        <div className="row">
          <h3>Сцена {s.number}</h3>
          <Menu label="Действия со сценой" button={<Ellipsis />}>
            <button onClick={() => show('Сцена')}>
              <Pencil />
              Изменить сцену
            </button>
            <button disabled={!index} onClick={() => move(index, index - 1)}>
              <ArrowUp />
              Переместить выше
            </button>
            <button disabled={index === p.scenes.length - 1} onClick={() => move(index, index + 1)}>
              <ArrowDown />
              Переместить ниже
            </button>
            <button disabled={p.scenes.length === 1} onClick={() => show('Удалить сцену')}>
              <Trash2 />
              Удалить сцену
            </button>
          </Menu>
        </div>
        {notes ? (
          <div className="fields">
            <label>
              Синопсис
              <textarea
                value={s.synopsis}
                onChange={(e) => change({ synopsis: e.target.value })}
                placeholder="Что происходит в сцене"
                rows={5}
              />
            </label>
            <label>
              Рабочие заметки
              <textarea
                value={s.notes}
                onChange={(e) => change({ notes: e.target.value })}
                rows={10}
                placeholder="Вопросы к съёмке"
              />
            </label>
          </div>
        ) : (
          <>
            <button className="scene-facts" onClick={() => show('Сцена')}>
              <strong>{s.location || 'Добавить место'}</strong>
              <small className="scene-meta">
                <span>{places[s.place]}</span>
                <span>{s.time || 'Время не указано'}</span>
                <span>{s.storyDay ? 'СД ' + s.storyDay : 'День не указан'}</span>
              </small>
            </button>
            {p.mode === 'Телепрограмма' && (
              <button className="link" onClick={() => show('Сцена')}>
                {s.duration ? 'Длительность ' + clock(s.duration) : 'Задать длительность блока'}
              </button>
            )}
            {cats.map(
              (cat) =>
                items.some((i) => i.cat === cat) && (
                  <Group key={cat} cat={cat} items={items.filter((i) => i.cat === cat)} />
                ),
            )}
            <div className="extra">
              <button onClick={() => show('Добавить ресурс')}>
                <Plus />
                Добавить ресурс
              </button>
              {!!s.hidden.length && (
                <button onClick={() => change({ hidden: [] })}>
                  <RotateCcw />
                  Вернуть скрытые ({s.hidden.length})
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  )
}
