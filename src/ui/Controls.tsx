import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import type { LucideIcon } from 'lucide-react'
export function Icon({
  label,
  icon: Symbol,
  ...props
}: { label: string; icon: LucideIcon } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} {...props}>
      <Symbol />
    </button>
  )
}
export function Menu({
  label,
  button,
  children,
  cls = '',
  align = 'right',
}: {
  label: string
  button: ReactNode
  children: ReactNode
  cls?: string
  align?: string
}) {
  const [open, toggle] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) toggle(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') toggle(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div ref={ref} className={'menu ' + align}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={label}
        className={cls}
        title={label}
        onClick={() => toggle(!open)}
      >
        {button}
      </button>
      {open && (
        <div className="popup" onClick={() => toggle(false)}>
          {children}
        </div>
      )}
    </div>
  )
}
