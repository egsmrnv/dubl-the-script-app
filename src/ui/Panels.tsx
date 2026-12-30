import { useEffect, useRef, useState } from 'react'
import {
  Search,
  Plus,
  Settings,
  TriangleAlert,
  Ellipsis,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  MapPin,
  Sun,
  Moon,
  Trees,
  Building,
  ChevronDown,
  Box,
  Users,
  Bus,
  Shirt,
  Drama,
  Dog,
  Flame,
  Radio,
  Video,
  Layers,
  UserRound,
  Trash2,
  Pencil,
  X,
  RotateCcw,
} from 'lucide-react'
import { cats, code, places, plain, key, type Category, type Item } from '../domain/model'
import { clock } from '../domain/export'
import { DayFilter } from './Days'
import { dayMatch } from '../domain/days'
import { Icon, Menu, Pager } from './Controls'
import { useDesk } from './state'

export const symbols = {
  Персонажи: Users,
  Реквизит: Box,
  Транспорт: Bus,
  Костюмы: Shirt,
  Грим: Drama,
  Животные: Dog,
  Массовка: UserRound,
  Спецэффекты: Flame,
  Звук: Radio,
  Техника: Video,
  Другое: Layers,
  Локации: MapPin,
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
            <span className="count">{p.scenes.length}</span>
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
            <span>{s.number.padStart(2, '0')}</span>
            <div>
              <strong>{s.location || 'Без места'}</strong>
              <small>
                {code(s, p.notation) || '—'}. <b>•</b> {s.time || 'Время?'} <b>•</b> СД {s.storyDay || '—'}
              </small>
            </div>
            {data.flagged.has(s.id) && <TriangleAlert className="warn" aria-label="Требуется проверка" />}
          </button>
        ))}
        {!subset.length && <p className="muted">Совпадений нет</p>}
      </div>
      <Pager current={actual} count={subset.length} size={size} select={setPage} />
      <button className="gear" onClick={() => show('Настройки')}>
        <Settings />
        Настройки
      </button>
    </aside>
  )
}
function Group({ cat, items }: { cat: Category; items: Item[] }) {
  const { setMark, show } = useDesk()
  const [open, toggle] = useState(true)
  const Symbol = symbols[cat]
  return (
    <div className="group" data-cat={cat}>
      <button className="group-title" aria-expanded={open} onClick={() => toggle(!open)}>
        <Symbol />
        <strong>{cat}</strong>
        <small>{items.length}</small>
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
            {cat === 'Персонажи' ? (
              <span className="initials">
                {i.name
                  .split(' ')
                  .slice(0, 2)
                  .map((t) => t[0]?.toUpperCase())
                  .join('')}
              </span>
            ) : (
              <span className="dot" />
            )}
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
            <button className="danger" disabled={p.scenes.length === 1} onClick={() => show('Удалить сцену')}>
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
                placeholder="Что происходит в сцене?"
                rows={5}
              />
            </label>
            <label>
              Рабочие заметки
              <textarea
                value={s.notes}
                onChange={(e) => change({ notes: e.target.value })}
                rows={10}
                placeholder="Идеи и вопросы к съёмке"
              />
            </label>
          </div>
        ) : (
          <>
            <button className="location" onClick={() => show('Сцена')}>
              <MapPin />
              {s.location || 'Добавить место'}
            </button>
            <button className="facts" onClick={() => show('Сцена')}>
              {/ночь|вечер/iu.test(s.time) ? <Moon /> : <Sun />}
              {s.time || 'Время'}
              <i />
              {s.place === 'ext' ? <Trees /> : <Building />}
              {places[s.place]}
            </button>
            <button className="day-tag" onClick={() => show('Сцена')}>
              <CalendarDays />
              Сценарный день <strong>{s.storyDay || 'Указать'}</strong>
            </button>
            {p.mode === 'Телепрограмма' && (
              <button className="link" onClick={() => show('Сцена')}>
                {s.duration ? 'Блок · ' + clock(s.duration) : 'Задать длительность блока'}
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
