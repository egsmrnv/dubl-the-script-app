import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { cats } from '../domain/model'
import { clock, planCsv } from '../domain/export'
import { matchPlanRow, planRows, statsSeries, type PlanFilter } from '../domain/plan'
import { download } from '../io'
import { Bars, Sequence } from './Charts'
import { DayFilter } from './Days'
import { useDesk } from './state'

const views = [
  ['overview', 'Обзор'],
  ['cast', 'Состав'],
  ['departments', 'Цеха'],
  ['locations', 'Места'],
  ['days', 'Дни'],
  ['scenes', 'Сцены'],
] as const
type StatsView = (typeof views)[number][0]

function hashQuery() {
  const raw = location.hash.split('?')[1] || ''
  return new URLSearchParams(raw)
}
function writeHash(params: URLSearchParams) {
  const query = params.toString()
  const next = '#/stats' + (query ? '?' + query : '')
  if (location.hash !== next) history.replaceState(null, '', next)
}
function readView(value: string | null): StatsView {
  return views.some(([key]) => key === value) ? (value as StatsView) : 'overview'
}

export function Stats() {
  const { p, data, go } = useDesk()
  const initial = hashQuery()
  const [view, setView] = useState<StatsView>(readView(initial.get('view')))
  const [filter, setFilter] = useState<PlanFilter>({
    band: initial.get('band') || '',
    speakers: initial.get('speakers') || '',
    stunts: initial.get('stunts') || '',
    day: initial.get('day') || '',
    cat: initial.get('cat') || '',
    place: initial.get('place') || '',
    location: initial.get('loc') || '',
  })
  const rows = useMemo(() => planRows(p, data), [p, data])
  const visible = useMemo(() => rows.filter((row) => matchPlanRow(row, filter)), [rows, filter])
  const series = useMemo(() => statsSeries(visible), [visible])
  useEffect(() => {
    const sync = () => {
      const query = hashQuery()
      setView(readView(query.get('view')))
      setFilter({
        band: query.get('band') || '',
        speakers: query.get('speakers') || '',
        stunts: query.get('stunts') || '',
        day: query.get('day') || '',
        cat: query.get('cat') || '',
        place: query.get('place') || '',
        location: query.get('loc') || '',
      })
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => {
    const params = new URLSearchParams()
    if (view !== 'overview') params.set('view', view)
    if (filter.band) params.set('band', filter.band)
    if (filter.speakers) params.set('speakers', filter.speakers)
    if (filter.stunts) params.set('stunts', filter.stunts)
    if (filter.day) params.set('day', filter.day)
    if (filter.cat) params.set('cat', filter.cat)
    if (filter.place) params.set('place', filter.place)
    if (filter.location) params.set('loc', filter.location)
    writeHash(params)
  }, [view, filter])
  function patch(next: PlanFilter) {
    setFilter((current) => ({ ...current, ...next }))
  }
  function openScenes(next: PlanFilter) {
    setFilter((current) => ({ ...current, ...next }))
    setView('scenes')
  }
  const filtered = Object.values(filter).some(Boolean)
  return (
    <main className="report stats">
      <div className="row">
        <div className="stats-views">
          {views.map(([key, label]) => (
            <button key={key} aria-current={view === key} onClick={() => setView(key)}>
              {label}
            </button>
          ))}
        </div>
        <button className="outline-btn" onClick={() => download(p.title + ' — статистика.csv', planCsv(p, data), 'text/csv')}>
          <Download />
          Скачать CSV
        </button>
      </div>
      <div className="filters">
        <select aria-label="Смена суток" value={filter.band || ''} onChange={(e) => patch({ band: e.target.value })}>
          <option value="">Все смены суток</option>
          <option value="day">Дневные</option>
          <option value="night">Ночные</option>
          <option value="unknown">Время не указано</option>
        </select>
        <select
          aria-label="Число говорящих"
          value={filter.speakers || ''}
          onChange={(e) => patch({ speakers: e.target.value })}
        >
          <option value="">Любое число говорящих</option>
          <option value="0">Без реплик</option>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={String(n)}>
              {n === 1 ? '1 говорящий' : n + ' говорящих'}
            </option>
          ))}
          <option value="7">7 и больше</option>
        </select>
        <select aria-label="Каскадёры" value={filter.stunts || ''} onChange={(e) => patch({ stunts: e.target.value })}>
          <option value="">Все сцены</option>
          <option value="1">Только с каскадёрами</option>
          <option value="0">Без каскадёров</option>
        </select>
        <DayFilter label="Сценарный день в статистике" value={filter.day || ''} onChange={(day) => patch({ day })} />
        <select aria-label="Цех" value={filter.cat || ''} onChange={(e) => patch({ cat: e.target.value })}>
          <option value="">Все цеха</option>
          {cats.map((cat) => (
            <option key={cat}>{cat}</option>
          ))}
        </select>
        {filtered && (
          <button
            className="outline-btn"
            onClick={() =>
              setFilter({ band: '', speakers: '', stunts: '', day: '', cat: '', place: '', location: '' })
            }
          >
            Сбросить фильтры
          </button>
        )}
      </div>
      {view === 'overview' && (
        <div className="stats-grid">
          <section>
            <h2>Смена суток</h2>
            <Bars items={series.bands} onPick={(band) => openScenes({ band })} />
          </section>
          <section>
            <h2>Площадки</h2>
            <Bars items={series.places} onPick={(place) => openScenes({ place })} />
          </section>
          <section>
            <h2>Каскадёры</h2>
            <Bars items={series.stunts} onPick={(stunts) => openScenes({ stunts })} />
          </section>
          <section className="stats-wide">
            <h2>Говорящие по порядку сцен</h2>
            <Sequence
              points={series.sequence}
              onPick={(id) => {
                const scene = p.scenes.find((item) => item.id === id)
                if (scene) go(scene)
              }}
            />
          </section>
        </div>
      )}
      {view === 'cast' && (
        <section>
          <h2>Сцены по числу говорящих</h2>
          <Bars items={series.speakers} onPick={(speakers) => openScenes({ speakers })} />
        </section>
      )}
      {view === 'departments' && (
        <section>
          <h2>Сцены по цехам</h2>
          <Bars items={series.departments} onPick={(cat) => openScenes({ cat })} />
        </section>
      )}
      {view === 'locations' && (
        <section>
          <h2>Сцены по местам</h2>
          <Bars items={series.locations} onPick={(location) => openScenes({ location })} />
        </section>
      )}
      {view === 'days' && (
        <section>
          <h2>Сцены по сценарным дням</h2>
          <Bars items={series.days} onPick={(day) => openScenes({ day })} />
        </section>
      )}
      {view === 'scenes' && (
        <div className="table plan-table">
          <div className={'plan-row plan-head' + (p.mode === 'Телепрограмма' ? ' tv' : '')}>
            <strong>Сцена</strong>
            <strong>Место</strong>
            <strong>Время</strong>
            <strong>День</strong>
            {p.mode === 'Телепрограмма' && <strong>Длительность</strong>}
            <strong>Говорящие</strong>
            <strong>Цеха</strong>
          </div>
          {visible.map((row) => (
            <button
              key={row.scene.id}
              className={'plan-row' + (p.mode === 'Телепрограмма' ? ' tv' : '')}
              onClick={() => go(row.scene)}
            >
              <span>{row.scene.number}</span>
              <span>{row.scene.location || 'Без места'}</span>
              <span>{row.scene.time || 'Время не указано'}</span>
              <span>{row.scene.storyDay ? 'СД ' + row.scene.storyDay : 'День не указан'}</span>
              {p.mode === 'Телепрограмма' && (
                <span>{row.scene.duration ? clock(row.scene.duration) : 'Длительность не указана'}</span>
              )}
              <span>{row.speakers.length ? row.speakers.join(', ') : 'Нет реплик'}</span>
              <span>{row.departments.length ? row.departments.join(', ') : 'Нет ресурсов'}</span>
            </button>
          ))}
          {!visible.length && <p className="muted">По этому фильтру сцен нет.</p>}
        </div>
      )}
    </main>
  )
}
