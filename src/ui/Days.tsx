import { useState } from 'react'
import { applyDay, dayChoices, dayValue } from '../domain/days'
import type { Project } from '../domain/model'
import { useDesk } from './state'
export function Notation({
  value,
  set,
}: {
  value: Project['notation']
  set: (v: Project['notation']) => void
}) {
  return (
    <label>
      Обозначения в редакторе
      <select
        value={value}
        aria-label="Обозначения в редакторе"
        onChange={(e) => set(e.target.value as Project['notation'])}
      >
        <option value="ru">НАТ. / ИНТ.</option>
        <option value="en">EXT. / INT.</option>
      </select>
    </label>
  )
}
export function DayFilter({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (v: string) => void
  label: string
}) {
  const { p } = useDesk()
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Все сценарные дни</option>
      {dayChoices(p.scenes).map(([day, n]) => (
        <option key={day} value={day || '?'}>
          {day ? 'День ' + day : 'День не указан'} · {n}
        </option>
      ))}
    </select>
  )
}
export function AssignDays() {
  const { p, index, show, replaceScenes } = useDesk()
  const [from, start] = useState(index),
    [to, end] = useState(p.scenes.length - 1)
  const [day, write] = useState(''),
    [overwrite, allow] = useState(false)
  const selection = p.scenes.slice(from, to + 1)
  const count = selection.filter((s) => overwrite || (!s.storyDay && !s.dayConflict)).length
  const options = p.scenes.map((s, i) => (
    <option key={s.id} value={i}>
      {s.number} · {s.location || 'Без места'}
      {s.storyDay ? ' · день ' + s.storyDay : ''}
    </option>
  ))
  return (
    <form
      className="fields"
      onSubmit={(e) => {
        e.preventDefault()
        if (!dayValue(day) || !count) return
        replaceScenes(applyDay(p.scenes, from, to, day, overwrite))
        show(undefined)
      }}
    >
      <small>Номер дня по хронологии истории. Укажите одну сцену или диапазон в текущем порядке.</small>
      <div className="pair">
        <label>
          С первой сцены
          <select
            aria-label="С первой сцены"
            value={from}
            onChange={(e) => {
              start(+e.target.value)
              if (+e.target.value > to) end(+e.target.value)
            }}
          >
            {options}
          </select>
        </label>
        <label>
          По сцену
          <select aria-label="По сцену" value={to} onChange={(e) => end(+e.target.value)}>
            {options}
          </select>
        </label>
      </div>
      <label>
        Сценарный день
        <input
          autoFocus
          placeholder="Например, 3 или 12А"
          value={day}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <label className="check">
        <input type="checkbox" checked={overwrite} onChange={(e) => allow(e.target.checked)} />
        Заменить уже указанные и спорные дни
      </label>
      {from > to ? (
        <small role="alert">Конец диапазона должен идти после начала.</small>
      ) : (
        <div className="summary">
          Выбрано сцен — {selection.length}. Изменится — {count}.
        </div>
      )}
      {day && !dayValue(day) && <small>Введите число до пяти цифр с необязательной буквой.</small>}
      <button className="solid" disabled={!count || !dayValue(day)}>
        Применить
      </button>
    </form>
  )
}
