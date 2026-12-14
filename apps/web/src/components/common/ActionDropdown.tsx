import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export interface ActionItem {
  label?: string
  icon?: string
  onClick?: () => void
  destructive?: boolean
  divider?: boolean
}

interface ActionDropdownProps {
  actions: ActionItem[]
  label?: string
}

const MENU_WIDTH = 192
const GAP = 4
const VIEWPORT_MARGIN = 8
const MAX_MENU_HEIGHT = 420

function menuPosition(rect: DOMRect) {
  const spaceBelow = window.innerHeight - rect.bottom - GAP - VIEWPORT_MARGIN
  const spaceAbove = rect.top - GAP - VIEWPORT_MARGIN
  const openUp = spaceBelow < 220 && spaceAbove > spaceBelow
  return {
    left: Math.max(VIEWPORT_MARGIN, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - VIEWPORT_MARGIN)),
    top: openUp ? rect.top - GAP : rect.bottom + GAP,
    openUp,
    maxHeight: Math.max(140, Math.min(MAX_MENU_HEIGHT, openUp ? spaceAbove : spaceBelow)),
  }
}

export default function ActionDropdown({ actions, label = 'Open actions' }: ActionDropdownProps) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<ReturnType<typeof menuPosition> | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as Node
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  /* Fixed positioning keeps the menu out of table/card overflow clipping.
     Close it when the page moves, otherwise the menu would float away. */
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onScroll = (event: Event) => {
      /* The menu itself scrolls when it is taller than the viewport. */
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', close)
    window.addEventListener('scroll', onScroll, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    if (open) {
      setOpen(false)
      return
    }
    setPosition(menuPosition(event.currentTarget.getBoundingClientRect()))
    setOpen(true)
  }

  return (
    <div ref={ref} className="relative inline-block text-left">
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
        </svg>
      </button>

      {open && position && createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={{
            position: 'fixed',
            top: position.top,
            left: position.left,
            width: MENU_WIDTH,
            maxHeight: position.maxHeight,
            transform: position.openUp ? 'translateY(-100%)' : undefined,
          }}
          className="z-[120] overflow-y-auto rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-xl py-1 origin-top-right animate-in fade-in zoom-in-95 duration-100"
        >
          {actions.map((action, i) => {
            if (action.divider) {
              return <div key={`d-${i}`} role="separator" className="my-1 border-t border-gray-100 dark:border-gray-700" />
            }
            return (
              <button
                key={i}
                type="button"
                role="menuitem"
                onClick={(e) => { e.stopPropagation(); action.onClick?.(); setOpen(false) }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors ${
                  action.destructive
                    ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10'
                    : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                }`}
              >
                {action.icon && (
                  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={action.icon} />
                  </svg>
                )}
                {action.label}
              </button>
            )
          })}
        </div>,
        document.body,
      )}
    </div>
  )
}
