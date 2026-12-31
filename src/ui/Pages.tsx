import { memo, useMemo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Printer, X, Download } from 'lucide-react'
import {
  coverParagraphs,
  indents,
  layoutWarnings,
  page,
  paginate,
  paragraphs,
  rows,
  type PageRow,
} from '../domain/layout'
import type { Project } from '../domain/model'
import { download } from '../io'
import { useDesk } from './state'
import { Icon } from './Controls'

export async function saveWord(p: Project, working = false) {
  const { word } = await import('../domain/word')
  download(
    p.title + (working ? ' — рабочий сценарий' : '') + '.docx',
    new Blob([Uint8Array.from(word(p, working))]),
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  )
}
function Sheet({ lines, number }: { lines: PageRow[]; number?: number }) {
  return (
    <article
      className="print-sheet"
      style={{
        width: page.width + 'mm',
        height: page.height + 'mm',
        fontFamily: '"' + page.font + '", monospace',
        fontSize: page.pt + 'pt',
        lineHeight: page.linePt + 'pt',
        padding: `${page.top}mm ${page.right}mm ${page.bottom}mm ${page.left}mm`,
      }}
    >
      {number && (
        <span className="page-number" style={{ top: page.header + 'mm', right: page.right + 'mm' }}>
          {number}
        </span>
      )}
      {lines.map(({ kind, gap, text }, i) => {
        const [l, r] = indents[kind]
        return (
          <div
            key={i}
            data-style={kind}
            style={{
              marginLeft: l + 'mm',
              marginRight: r + 'mm',
              marginTop: gap * page.linePt + 'pt',
              height: page.linePt + 'pt',
              textAlign: ['author', 'title', 'basis'].includes(kind) ? 'center' : 'left',
            }}
          >
            {text}
          </div>
        )
      })}
    </article>
  )
}
export const Pages = memo(function Pages({
  project,
  working = false,
}: {
  project: Project
  working?: boolean
}) {
  return (
    <>
      <Sheet lines={rows(coverParagraphs(project))} />
      {paginate(paragraphs(project, working)).map((lines, i) => (
        <Sheet key={i} lines={lines} number={i + 1} />
      ))}
    </>
  )
})
export function Preview({
  working,
  setWorking,
}: {
  working: boolean
  setWorking: (working: boolean) => void
}) {
  const { p, show, data } = useDesk()
  const ref = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const [scale, zoom] = useState(1)
  useEffect(() => {
    const dialog = ref.current!,
      box = canvas.current!
    dialog.showModal()
    const observer = new ResizeObserver(([entry]) =>
      zoom(Math.min(1, entry.contentRect.width / ((page.width * 96) / 25.4))),
    )
    observer.observe(box)
    return () => {
      observer.disconnect()
      dialog.close()
    }
  }, [])
  const warnings = useMemo(() => layoutWarnings(p, working), [p, working])
  return (
    <dialog ref={ref} className="preview" aria-label="Предпросмотр" onCancel={() => show(undefined)}>
      <div className="preview-actions">
        <button className="link" onClick={() => show('Титульный лист')}>
          Титульный лист
        </button>
        <button className="outline-btn" onClick={() => saveWord(p, working)}>
          <Download />
          DOCX
        </button>
        <button className="solid" onClick={() => window.print()}>
          <Printer />
          Печать
        </button>
        <Icon label="Закрыть" icon={X} onClick={() => show(undefined)} />
      </div>
      <div className="preview-mode">
        <label>
          Версия документа
          <select
            value={working ? 'working' : 'literary'}
            onChange={(e) => setWorking(e.target.value === 'working')}
          >
            <option value="literary">Литературная</option>
            <option value="working">Рабочая, с номерами сцен и СД</option>
          </select>
        </label>
      </div>
      {(warnings.length > 0 || data.issues.length > 0) && (
        <div className="preview-notice">
          {warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          {!!data.issues.length && <p>Замечания в разделе «Проверка» — {data.issues.length}.</p>}
        </div>
      )}
      <div className="preview-canvas" ref={canvas}>
        <div style={{ zoom: scale } as CSSProperties}>
          <Pages project={p} working={working} />
        </div>
      </div>
    </dialog>
  )
}
