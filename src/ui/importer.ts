import { lexiconBytes } from '../lexicon'
import { useEffect, useMemo, useState } from 'react'
import type { Project } from '../domain/model'
import { parse } from '../domain/parser'
import { seed, type prepare } from '../domain/resources'

const limit = 6_000_000
type Result = { source: string; project?: Project; error?: string }
type Parsed = { project: Project; facts: ReturnType<typeof prepare>; error?: boolean }
export function useImport(source: string, saved?: Project) {
  const [result, finish] = useState<Result>()
  const tooLong = source.length > limit
  const large = source.length >= 50000 && !tooLong && !saved && !!source.trim()
  const small = useMemo(
    () => saved || (!large && !tooLong && source.trim() ? parse(source, 'Черновик') : undefined),
    [source, saved, large, tooLong],
  )
  useEffect(() => {
    if (!large) return
    let worker: Worker | undefined
    const failed = () =>
      finish({ source, error: 'Не удалось разобрать большой файл. Проверьте структуру и повторите импорт.' })
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL('../import.worker.ts', import.meta.url), { type: 'module' })
        worker.onmessage = ({ data }: MessageEvent<Parsed>) => {
          if (data.error) {
            failed()
            return
          }
          seed(data.project, data.facts)
          finish({ source, project: data.project })
          worker?.terminate()
        }
        worker.onerror = failed
        worker.postMessage({ source, bytes: lexiconBytes })
      } catch {
        failed()
      }
    }, 90)
    return () => {
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [source, large])
  const ready = large && result?.source === source ? result : undefined
  return {
    preview: small || ready?.project,
    analysing: large && !ready,
    parseError: tooLong ? 'Текст превышает 6 млн знаков.' : ready?.error,
  }
}
