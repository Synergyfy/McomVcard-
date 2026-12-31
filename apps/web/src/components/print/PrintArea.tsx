import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Renders children into a dedicated #print-root element outside #app.
 *
 * index.css hides #app and shows #print-root only while printing, so the
 * dashboard chrome never leaks into a printed card.
 */
export default function PrintArea({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const element = document.createElement('div')
    element.id = 'print-root'
    document.body.appendChild(element)
    setHost(element)
    return () => {
      element.remove()
    }
  }, [])

  return host ? createPortal(children, host) : null
}
