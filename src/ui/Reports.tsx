import { layoutWarnings } from '../domain/layout'
import { useState } from 'react'
import { CheckCircle2, Download, RotateCcw } from 'lucide-react'
import { useDesk } from './state'
import { cats, key, type Decision } from '../domain/model'
import { symbols } from './Panels'
import { csv } from '../domain/export'
import { download } from '../io'

export function Resources() {
  const { p, data, go } = useDesk()
  const [q, search] = useState('')
  const [cat, filter] = useState('')
  const list = data.records.filter((r) => (!cat || cat === r.cat) && key(r.name).includes(key(q)))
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
          onChange={(e) => search(e.target.value)}
        />
        <select value={cat} onChange={(e) => filter(e.target.value)} aria-label="Категория">
          <option value="">Все категории</option>
          {['Локации', ...cats].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <div className="table">
        <div className="record">
          <strong>Название</strong>
          <strong>Категория</strong>
          <strong>Сцены</strong>
        </div>
        {list.map((r) => {
          const Symbol = symbols[r.cat]
          return (
            <div key={r.name + r.cat} className="record" data-cat={r.cat}>
              <b>{r.name}</b>
              <span>
                <Symbol />
                {r.cat}
              </span>
              <div>
                {r.scenes.map((s) => (
                  <button className="outline-btn" key={s.id} onClick={() => go(s)} title={s.location}>
                    {s.number}
                  </button>
                ))}
              </div>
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
export function Review() {
  const { data, p, patch, edit, show, go } = useDesk()
  const warnings = layoutWarnings(p)
  function resolve(pair: Decision, chosen = '') {
    patch({ decisions: [...p.decisions, { ...pair, chosen }] })
  }
  return (
    <main className="report">
      <h1>Проверка сценария</h1>
      <p className="muted">
        Проверьте заголовки и совпадения имён. Выбранное имя попадёт в ведомость и в подписи реплик при
        экспорте. Текст в редакторе останется прежним.
      </p>
      {warnings.map((w) => (
        <section key={w} className="issue">
          <p>{w}</p>
          <button
            className="link"
            onClick={() => show(w.includes('титульном') ? 'Титульный лист' : 'Предпросмотр')}
          >
            {w.includes('титульном') ? 'Титульный лист' : 'Предпросмотр'}
          </button>
        </section>
      ))}
      {!data.issues.length && !warnings.length && (
        <div className="ok">
          <CheckCircle2 />
          Открытых вопросов нет
        </div>
      )}
      {data.issues.map(({ scene: s, title, detail, pair, normalize, body }) => (
        <section className="issue" key={s.id + detail}>
          <button className="link" onClick={() => go(s)}>
            Сцена {s.number} · {s.location || 'Без места'}
          </button>
          <h3>{title}</h3>
          <p>{detail}</p>
          <div className="actions">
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
                {normalize && (
                  <button className="solid" onClick={() => edit(s, { confirmed: true })}>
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
      ))}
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
