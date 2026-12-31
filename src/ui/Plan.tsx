import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { cats } from '../domain/model'
import { dayMatch } from '../domain/days'
import { planCsv } from '../domain/export'
import { planRows, planSummary } from '../domain/plan'
import { download } from '../io'
import { DayFilter } from './Days'
import { useDesk } from './state'

function hashQuery() {
  const raw = location.hash.split('?')[1] || ''
  return new URLSearchParams(raw)
}
function writeHash(params: URLSearchParams) {
  const query = params.toString()
  const next = '#/plan' + (query ? '?' + query : '')
  if (location.hash !== next) history.replaceState(null, '', next)
}

export function Plan() {
  const { p, data, go } = useDesk()
  const initial = hashQuery()
  const [band, setBand] = useState(initial.get('band') || '')
  const [speakers, setSpeakers] = useState(initial.get('speakers') || '')
  const [stunts, setStunts] = useState(initial.get('stunts') || '')
  const [day, setDay] = useState(initial.get('day') || '')
  const [department, setDepartment] = useState(initial.get('cat') || '')
  const rows = useMemo(() => planRows(p, data), [p, data])
  const summary = useMemo(() => planSummary(rows), [rows])
  useEffect(() => {
    const sync = () => {
      const query = hashQuery()
      setBand(query.get('band') || '')
      setSpeakers(query.get('speakers') || '')
      setStunts(query.get('stunts') || '')
      setDay(query.get('day') || '')
      setDepartment(query.get('cat') || '')
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => {
    const params = new URLSearchParams()
    if (band) params.set('band', band)
    if (speakers) params.set('speakers', speakers)
    if (stunts) params.set('stunts', stunts)
    if (day) params.set('day', day)
    if (department) params.set('cat', department)
    writeHash(params)
  }, [band, speakers, stunts, day, department])
  const visible = rows.filter((row) => {
    if (band && row.band !== band) return false
    if (speakers === '0' && row.speakers.length !== 0) return false
    if (speakers === '7' && row.speakers.length < 7) return false
    if (speakers && speakers !== '0' && speakers !== '7' && row.speakers.length !== Number(speakers)) return false
    if (stunts === '1' && !row.stunts.length) return false
    if (day && !dayMatch(row.scene, day)) return false
    if (department && !row.departments.some((cat) => cat === department)) return false
    return true
  })
  function pick(next: { band?: string; speakers?: string; stunts?: string; day?: string; cat?: string }) {
    if (next.band !== undefined) setBand(band === next.band ? '' : next.band)
    if (next.speakers !== undefined) setSpeakers(speakers === next.speakers ? '' : next.speakers)
    if (next.stunts !== undefined) setStunts(stunts === next.stunts ? '' : next.stunts)
    if (next.day !== undefined) setDay(day === next.day ? '' : next.day)
    if (next.cat !== undefined) setDepartment(department === next.cat ? '' : next.cat)
  }
  const stats = [
    {
      label: 'Всего сцен',
      count: summary.scenes,
      apply: () => {
        setBand('')
        setSpeakers('')
        setStunts('')
        setDay('')
        setDepartment('')
      },
    },
    { label: 'Дневные', count: summary.day, apply: () => pick({ band: 'day' }) },
    { label: 'Ночные', count: summary.night, apply: () => pick({ band: 'night' }) },
    { label: 'Время не указано', count: summary.unknownTime, apply: () => pick({ band: 'unknown' }) },
    { label: 'Без реплик', count: summary.silent, apply: () => pick({ speakers: '0' }) },
    ...summary.speakers
      .filter((item) => item.count || Number(item.key) >= 4)
      .map((item) => ({
        label: item.label,
        count: item.count,
        apply: () => pick({ speakers: item.key }),
      })),
    { label: '7 говорящих и больше', count: summary.moreSpeakers, apply: () => pick({ speakers: '7' }) },
    { label: 'Сцены с каскадёрами', count: summary.stunts, apply: () => pick({ stunts: '1' }) },
    { label: 'День не указан', count: summary.missingDay, apply: () => pick({ day: '?' }) },
  ]
  return (
    <main className="report">
      <div className="row">
        <div className="filters">
          <select aria-label="Смена суток" value={band} onChange={(e) => setBand(e.target.value)}>
            <option value="">Все смены суток</option>
            <option value="day">Дневные</option>
            <option value="night">Ночные</option>
            <option value="unknown">Время не указано</option>
          </select>
          <select aria-label="Число говорящих" value={speakers} onChange={(e) => setSpeakers(e.target.value)}>
            <option value="">Любое число говорящих</option>
            <option value="0">Без реплик</option>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={String(n)}>
                {n === 1 ? '1 говорящий' : n + ' говорящих'}
              </option>
            ))}
            <option value="7">7 и больше</option>
          </select>
          <select aria-label="Каскадёры" value={stunts} onChange={(e) => setStunts(e.target.value)}>
            <option value="">Все сцены</option>
            <option value="1">Только с каскадёрами</option>
          </select>
          <DayFilter label="Сценарный день в плане" value={day} onChange={setDay} />
          <select aria-label="Цех" value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">Все цеха</option>
            {cats.map((cat) => (
              <option key={cat}>{cat}</option>
            ))}
          </select>
        </div>
        <button className="outline-btn" onClick={() => download(p.title + ' — план.csv', planCsv(p, data), 'text/csv')}>
          <Download />
          Скачать план CSV
        </button>
      </div>
      <div className="table plan-summary">
        {stats.map((item) => (
          <button key={item.label} className="plan-stat" onClick={item.apply}>
            <span>{item.label}</span>
            <strong>{item.count}</strong>
          </button>
        ))}
      </div>
      <div className="table plan-table">
        <div className="plan-row plan-head">
          <strong>Сцена</strong>
          <strong>Место</strong>
          <strong>Время</strong>
          <strong>Говорящие</strong>
          <strong>Цеха</strong>
        </div>
        {visible.map((row) => (
          <button key={row.scene.id} className="plan-row" onClick={() => go(row.scene)}>
            <span>{row.scene.number}</span>
            <span>{row.scene.location || 'Без места'}</span>
            <span>
              {(row.scene.time || 'Время не указано') + (row.scene.storyDay ? ', СД ' + row.scene.storyDay : '')}
            </span>
            <span>{row.speakers.length ? row.speakers.join(', ') : 'Нет реплик'}</span>
            <span>{row.departments.length ? row.departments.join(', ') : 'Нет ресурсов'}</span>
          </button>
        ))}
        {!visible.length && <p className="muted">По этому фильтру сцен нет.</p>}
      </div>
      <p className="muted">
        Площадки: {summary.places.filter((item) => item.count).map((item) => item.label + ' ' + item.count).join(', ') || 'нет'}
      </p>
    </main>
  )
}
