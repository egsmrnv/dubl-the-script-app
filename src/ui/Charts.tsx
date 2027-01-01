import type { CountItem } from '../domain/plan'

export function Bars({
  items,
  onPick,
}: {
  items: CountItem[]
  onPick?: (key: string) => void
}) {
  const visible = items.filter((item) => item.count)
  const peak = Math.max(1, ...visible.map((item) => item.count))
  if (!visible.length) return <p className="muted">Нет данных для этой сводки.</p>
  return (
    <div className="bars">
      {visible.map((item) => (
        <button key={item.key} className="bar-row" onClick={() => onPick?.(item.key)} disabled={!onPick}>
          <span>{item.label}</span>
          <span className="bar-track" aria-hidden="true">
            <span className="bar-fill" style={{ width: (item.count / peak) * 100 + '%' }} />
          </span>
          <strong>{item.count}</strong>
        </button>
      ))}
    </div>
  )
}

export function Sequence({
  points,
  onPick,
}: {
  points: { id: string; number: string; speakers: number }[]
  onPick?: (id: string) => void
}) {
  if (!points.length) return <p className="muted">Нет сцен для графика.</p>
  const width = 640
  const height = 188
  const pad = 22
  const peak = Math.max(1, ...points.map((point) => point.speakers))
  const coords = points.map((point, index) => {
    const x = pad + (points.length === 1 ? (width - 2 * pad) / 2 : (index * (width - 2 * pad)) / (points.length - 1))
    const y = height - pad - (point.speakers / peak) * (height - 2 * pad)
    return { ...point, x, y }
  })
  const showNumbers = points.length <= 16
  return (
    <svg className="sequence" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Число говорящих по порядку сцен">
      <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} />
      <line x1={pad} y1={pad} x2={pad} y2={height - pad} />
      {coords.length > 1 && (
        <polyline fill="none" points={coords.map((point) => point.x + ',' + point.y).join(' ')} />
      )}
      {coords.map((point) => (
        <rect
          key={point.id}
          x={point.x - 3}
          y={point.y - 3}
          width="6"
          height="6"
          onClick={() => onPick?.(point.id)}
        >
          <title>
            {point.number}: {point.speakers}
          </title>
        </rect>
      ))}
      {showNumbers &&
        coords.map((point) => (
          <text key={point.id + '-n'} x={point.x} y={height - 6} textAnchor="middle">
            {point.number}
          </text>
        ))}
    </svg>
  )
}
