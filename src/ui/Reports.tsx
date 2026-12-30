import { layoutWarnings } from '../domain/layout'
import { useMemo, useState } from 'react'
import { CheckCircle2, Download, RotateCcw } from 'lucide-react'
import { useDesk } from './state'
import { cats, key, plain, numberFor, type Scene, type Decision } from '../domain/model'
import { symbols } from './Panels'
import { csv } from '../domain/export'
import { applyFixes, type Issue } from '../domain/resources'
import { DayFilter } from './Days'
import { Pager } from './Controls'
import { dayMatch } from '../domain/days'
import { download } from '../io'

function SceneLinks({ scenes }: { scenes: Scene[] }) {
  const { go } = useDesk()
  const [more, show] = useState(false)
  return (
    <div>
      {scenes.slice(0, more ? undefined : 10).map((s) => (
        <button
          className="outline-btn"
          key={s.id}
          onClick={() => go(s)}
          title={s.location + ' · СД ' + (s.storyDay || '—')}
        >
          {s.number}
        </button>
      ))}
      {scenes.length > 10 && (
        <button className="link" onClick={() => show(!more)}>
          {more ? 'Свернуть' : 'Ещё ' + (scenes.length - 10)}
        </button>
      )}
    </div>
  )
}
export function Resources() {
  const { p, data } = useDesk()
  const [day, selectDay] = useState('')
  const [page, select] = useState(0)
  const size = 30
  const [q, search] = useState('')
  const [cat, filter] = useState('')
  const list = data.records
    .map((r) => (day ? { ...r, scenes: r.scenes.filter((s) => dayMatch(s, day)) } : r))
    .filter((r) => r.scenes.length && (!cat || cat === r.cat) && key(r.name).includes(key(q)))
  const current = Math.min(page, Math.max(0, Math.ceil(list.length / size) - 1))
  return (
    <main className="report">
      <div className="row">
        <h1>Ресурсы</h1>
        <button className="outline-btn" onClick={() => download(p.title + '.csv', csv(data), 'text/csv')}>
          <Download />
          Вся ведомость CSV
        </button>
      </div>
      <div className="filters">
        <input
          type="search"
          aria-label="Поиск ресурса"
          placeholder="Название или имя"
          value={q}
          onChange={(e) => {
            search(e.target.value)
            select(0)
          }}
        />
        <select
          value={cat}
          onChange={(e) => {
            filter(e.target.value)
            select(0)
          }}
          aria-label="Категория"
        >
          <option value="">Все категории</option>
          {['Локации', ...cats].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <DayFilter
          label="Сценарный день в ведомости"
          value={day}
          onChange={(v) => {
            selectDay(v)
            select(0)
          }}
        />
      </div>
      <Pager current={current} count={list.length} size={size} select={select} />
      <div className="table">
        <div className="record">
          <strong>Название</strong>
          <strong>Категория</strong>
          <strong>Сцены</strong>
        </div>
        {list.slice(current * size, current * size + size).map((r) => {
          const Symbol = symbols[r.cat]
          return (
            <div key={r.name + r.cat} className="record" data-cat={r.cat}>
              <b>{r.name}</b>
              <span>
                <Symbol />
                {r.cat}
              </span>
              <SceneLinks key={day} scenes={r.scenes} />
            </div>
          )
        })}
        {!list.length && (
          <p className="muted">Ресурсы не найдены. Измените фильтр или добавьте ресурс в разборе сцены.</p>
        )}
      </div>
    </main>
  )
}
const fixable = (i: Issue) => i.normalize || i.fix?.format
function category(i: Issue) {
  if (i.pair) return 'Имена'
  if (fixable(i)) return 'Оформление'
  if (i.body) return 'Текст'
  return 'Заголовки и дни'
}
export function Review() {
  const { data, p, patch, show, go, replaceScenes } = useDesk()
  const [filter, choose] = useState('')
  const [q, search] = useState('')
  const [page, select] = useState(0)
  const size = 20
  const warnings = useMemo(() => layoutWarnings(p), [p])
  const counts = new Map<string, number>()
  for (const issue of data.issues) counts.set(category(issue), (counts.get(category(issue)) || 0) + 1)
  const selected = data.issues.filter(
    (i) =>
      (!filter || filter === category(i)) &&
      (!q || [i.scene.number, i.scene.location, i.title, i.detail].some((t) => key(t).includes(key(q)))),
  )
  const current = Math.min(page, Math.max(0, Math.ceil(selected.length / size) - 1))
  const batch = selected.filter(fixable)
  const unassigned = p.scenes.filter((s) => !s.storyDay).length
  function correct(issues: Issue[]) {
    replaceScenes(applyFixes(p.scenes, issues))
  }
  function resolve(pair: Decision, chosen = '') {
    patch({ decisions: [...p.decisions, { ...pair, chosen }] })
  }
  return (
    <main className="report">
      <h1>Проверка сценария</h1>
      <p className="muted">
        Проверьте предложения перед применением. Исходник останется в меню проекта. Исправления касаются
        рабочей копии.
      </p>
      <div className="filters">
        <input
          type="search"
          value={q}
          aria-label="Поиск замечания"
          placeholder="Сцена, локация или замечание"
          onChange={(e) => {
            search(e.target.value)
            select(0)
          }}
        />
        <select
          aria-label="Тип замечания"
          value={filter}
          onChange={(e) => {
            choose(e.target.value)
            select(0)
          }}
        >
          <option value="">Все замечания · {data.issues.length}</option>
          {['Оформление', 'Имена', 'Заголовки и дни', 'Текст'].map((t) => (
            <option value={t} key={t}>
              {t} · {counts.get(t) || 0}
            </option>
          ))}
        </select>
        {batch.length > 1 && (
          <button className="solid" onClick={() => correct(batch)}>
            Исправить оформление ({batch.length})
          </button>
        )}
      </div>
      <Pager current={current} count={selected.length} size={size} select={select} />
      {unassigned > 0 && !q && (!filter || filter === 'Заголовки и дни') && (
        <div className="review-note row">
          <span>
            Без сценарного дня — {unassigned} из {p.scenes.length}
          </span>
          <button className="link" onClick={() => show('Сценарные дни')}>
            Указать дни
          </button>
        </div>
      )}
      {!filter &&
        !q &&
        warnings.map((w) => (
          <section key={w} className="review-note row">
            <span>{w}</span>
            <button
              className="link"
              onClick={() => show(w.includes('титульном') ? 'Титульный лист' : 'Предпросмотр')}
            >
              {w.includes('титульном') ? 'Титульный лист' : 'Предпросмотр'}
            </button>
          </section>
        ))}
      {!unassigned && !data.issues.length && !warnings.length && (
        <div className="ok">
          <CheckCircle2 />
          Открытых вопросов нет
        </div>
      )}
      {!selected.length && (!!filter || !!q) && <p className="muted">По этому фильтру замечаний нет.</p>}
      {selected.slice(current * size, current * size + size).map((issue, i) => {
        const { scene: s, title, detail, pair, normalize, body, fix, line } = issue
        return (
          <section className="issue" key={s.id + title + i}>
            <button className="link" onClick={() => go(s)}>
              Сцена {s.number} · {s.location || 'Без места'} {!!line && ' · строка ' + line}
            </button>
            <h3>{title}</h3>
            <p>{detail}</p>
            {fix && (
              <div className="correction">
                <del>
                  {fix.before}
                  {s.blocks[fix.index]?.attrs.colon ? ':' : ''}
                </del>
                <ins>{fix.after.map(plain).join('\n')}</ins>
              </div>
            )}
            <div className="actions">
              {fix && (
                <button className="solid" onClick={() => correct([issue])}>
                  Применить
                </button>
              )}
              {body ? (
                <button className="outline-btn" onClick={() => go(s)}>
                  Открыть текст
                </button>
              ) : pair ? (
                <>
                  <button className="solid" onClick={() => resolve(pair, pair.b)}>
                    Объединить как «{pair.b}»
                  </button>
                  <button className="outline-btn" onClick={() => resolve(pair, pair.a)}>
                    Как «{pair.a}»
                  </button>
                  <button onClick={() => resolve(pair)}>Разные люди</button>
                </>
              ) : (
                <>
                  {title === 'Повтор номера' && (
                    <button
                      className="solid"
                      onClick={() =>
                        replaceScenes(
                          p.scenes.map((item) => (item === s ? { ...s, number: numberFor(p) } : item)),
                        )
                      }
                    >
                      Назначить № {numberFor(p)}
                    </button>
                  )}
                  {title === 'Неполный заголовок' &&
                    (s.place === 'unknown' || s.place === 'both') &&
                    (['ext', 'int'] as const).map((place) => (
                      <button
                        className="outline-btn"
                        key={place}
                        onClick={() =>
                          replaceScenes(
                            p.scenes.map((item) => (item === s ? { ...s, place, confirmed: true } : item)),
                          )
                        }
                      >
                        {place === 'ext' ? 'Натура' : 'Интерьер'}
                      </button>
                    ))}
                  {normalize && (
                    <button className="solid" onClick={() => correct([issue])}>
                      Подтвердить формат
                    </button>
                  )}
                  <button
                    className="outline-btn"
                    onClick={() => {
                      go(s)
                      show('Сцена')
                    }}
                  >
                    Изменить заголовок
                  </button>
                </>
              )}
            </div>
          </section>
        )
      })}
      {!!p.decisions.length && (
        <>
          <h2>Решения по именам</h2>
          {p.decisions.map((d) => (
            <section className="issue row" key={d.a + d.b}>
              <span>
                {d.a} / {d.b} → <strong>{d.chosen || 'Разные люди'}</strong>
              </span>
              <button
                className="link"
                onClick={() => patch({ decisions: p.decisions.filter((i) => i !== d) })}
              >
                <RotateCcw />
                Отменить
              </button>
            </section>
          ))}
        </>
      )}
    </main>
  )
}
