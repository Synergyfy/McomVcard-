import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { normalizePersonalizationText } from '../../services/personalization'

interface PlaceholderVisibilityValue {
  showPlaceholders: boolean
  setShowPlaceholders: (visible: boolean) => void
  togglePlaceholders: () => void
}

const PlaceholderVisibilityContext = createContext<PlaceholderVisibilityValue | null>(null)

/** Placeholder suggestion chips stay hidden by default on every admin page. */
export function PlaceholderVisibilityProvider({ children }: { children: ReactNode }) {
  const [showPlaceholders, setShowPlaceholders] = useState(false)
  return (
    <PlaceholderVisibilityContext.Provider
      value={{
        showPlaceholders,
        setShowPlaceholders,
        togglePlaceholders: () => setShowPlaceholders(prev => !prev),
      }}
    >
      {children}
    </PlaceholderVisibilityContext.Provider>
  )
}

export function usePlaceholderVisibility(): PlaceholderVisibilityValue {
  return useContext(PlaceholderVisibilityContext) ?? {
    showPlaceholders: false,
    setShowPlaceholders: () => {},
    togglePlaceholders: () => {},
  }
}

export function PlaceholderVisibilityToggle() {
  const { showPlaceholders, togglePlaceholders } = usePlaceholderVisibility()
  return (
    <button
      type="button"
      onClick={togglePlaceholders}
      aria-pressed={showPlaceholders}
      title={showPlaceholders ? 'Hide placeholder suggestions' : 'Show placeholder suggestions'}
      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-colors ${
        showPlaceholders
          ? 'border-orange-300 bg-orange-50 text-orange-600 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300'
          : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
      }`}
    >
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        {showPlaceholders && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />}
      </svg>
      {showPlaceholders ? 'Hide placeholders' : 'Show placeholders'}
    </button>
  )
}

/** Inline toggle + chips rendered right below each field. Hidden by default. */
export function PlaceholderSuggestionChips({ tokens, onInsert }: {
  tokens: string[]
  onInsert: (token: string) => void
}) {
  const { showPlaceholders, togglePlaceholders } = usePlaceholderVisibility()
  if (tokens.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1 mt-1.5">
      <button
        type="button"
        onClick={togglePlaceholders}
        aria-expanded={showPlaceholders}
        title={showPlaceholders ? 'Hide placeholder suggestions' : 'Show placeholder suggestions'}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-orange-200 bg-orange-50/60 text-[11px] font-semibold text-orange-600 hover:bg-orange-100 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-500/20 transition-colors"
      >
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          {showPlaceholders && <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />}
        </svg>
        {showPlaceholders ? 'Hide placeholders' : 'Show placeholders'}
      </button>
      {showPlaceholders && tokens.map(token => (
        <button
          key={token}
          type="button"
          onMouseDown={e => e.preventDefault()}
          onClick={() => onInsert(token)}
          title={`Insert ${token} at the cursor`}
          className="px-1.5 py-0.5 rounded-md border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50 text-[10px] font-mono text-gray-600 dark:text-gray-300 hover:border-orange-300 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-500/10"
        >
          {token}
        </button>
      ))}
    </div>
  )
}

/* Build the editable DOM for a placeholder field. Placeholders are
   rendered as non-editable chips so the admin can only type before or
   after them — the token itself stays intact. */
function paintTokenField(el: HTMLDivElement, value: string) {
  el.innerHTML = ''
  const parts = value.split(/(\{\w+\})/g)
  for (const part of parts) {
    if (!part) continue
    if (/^\{\w+\}$/.test(part)) {
      const chip = document.createElement('span')
      chip.dataset.token = part
      chip.contentEditable = 'false'
      chip.textContent = part
      chip.title = 'Placeholder — filled in for each recipient'
      chip.className = 'inline-flex items-center rounded-md border border-orange-200 bg-orange-50 px-1 py-0.5 mx-0.5 font-mono text-xs font-semibold text-orange-600 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300'
      el.appendChild(chip)
    } else {
      const lines = part.split('\n')
      lines.forEach((line, i) => {
        if (i > 0) el.appendChild(document.createElement('br'))
        if (line) el.appendChild(document.createTextNode(line))
      })
    }
  }
}

function readTokenField(el: HTMLDivElement): string {
  return el.innerText.replace(/\u00a0/g, ' ').replace(/\u200b/g, '').replace(/\n+$/g, '')
}

/* Tokens typed by hand stay as plain text until the field loses focus.
   This detects those so the blur handler can turn them into chips. */
function hasRawTokenText(el: HTMLDivElement): boolean {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let node = walker.nextNode()
  while (node) {
    if (/\{\w+\}/.test(node.textContent ?? '') && !(node.parentElement?.closest('[data-token]'))) {
      return true
    }
    node = walker.nextNode()
  }
  return false
}

export default function PlaceholderField({ label, value, onChange, tokens, placeholder, hint, multiline = false, controls }: {
  label: string
  value: string
  onChange: (v: string) => void
  tokens: string[]
  placeholder?: string
  hint?: string
  multiline?: boolean
  controls?: ReactNode
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const focused = useRef(false)
  const savedRange = useRef<Range | null>(null)

  const rememberCaret = () => {
    const el = ref.current
    const selection = window.getSelection()
    if (!el || !selection || selection.rangeCount === 0) return
    const range = selection.getRangeAt(0)
    if (!el.contains(range.commonAncestorContainer)) return
    savedRange.current = range.cloneRange()
  }

  useEffect(() => {
    const el = ref.current
    if (!el || focused.current) return
    const next = normalizePersonalizationText(value)
    if (readTokenField(el) !== next) paintTokenField(el, next)
  }, [value])

  /* Remember the caret while the admin types or clicks inside the field.
     Clicking a placeholder chip below then inserts at the caret instead of
     falling back to the start of the field. */
  useEffect(() => {
    const onSelectionChange = () => {
      if (focused.current) rememberCaret()
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [])

  const insert = (token: string) => {
    const el = ref.current
    if (!el) return
    const wasFocused = document.activeElement === el
    focused.current = true
    el.focus()

    const selection = window.getSelection()
    let range: Range | null = null

    /* Prefer the last known caret: a toolbar button can steal focus and the
       browser may restore the caret at the start of the editable area. */
    if (savedRange.current && el.contains(savedRange.current.commonAncestorContainer)) {
      range = savedRange.current.cloneRange()
    } else if (wasFocused && selection && selection.rangeCount > 0) {
      const live = selection.getRangeAt(0)
      if (el.contains(live.commonAncestorContainer)) range = live.cloneRange()
    }
    if (!range) {
      /* No caret has ever been placed in the field — append instead of
         dropping the token at the start of the text. */
      range = document.createRange()
      range.selectNodeContents(el)
      range.collapse(false)
    }
    range.deleteContents()

    /* Keep words readable: add a space before/after the token only when the
       neighbouring text doesn't already provide one. */
    const beforeRange = range.cloneRange()
    beforeRange.selectNodeContents(el)
    beforeRange.setEnd(range.startContainer, range.startOffset)
    const caretBefore = beforeRange.toString()

    const afterRange = range.cloneRange()
    afterRange.selectNodeContents(el)
    afterRange.setStart(range.endContainer, range.endOffset)
    const caretAfter = afterRange.toString()

    const chip = document.createElement('span')
    chip.dataset.token = token
    chip.contentEditable = 'false'
    chip.textContent = token
    chip.title = 'Placeholder — filled in for each recipient'
    chip.className = 'inline-flex items-center rounded-md border border-orange-200 bg-orange-50 px-1 py-0.5 mx-0.5 font-mono text-xs font-semibold text-orange-600 dark:border-orange-500/40 dark:bg-orange-500/10 dark:text-orange-300'

    const fragment = document.createDocumentFragment()
    if (caretBefore && !/\s$/.test(caretBefore)) fragment.appendChild(document.createTextNode(' '))
    fragment.appendChild(chip)
    const space = /^\s/.test(caretAfter) ? null : document.createTextNode(' ')
    if (space) fragment.appendChild(space)
    range.insertNode(fragment)

    const caret = document.createRange()
    caret.setStartAfter(space ?? chip)
    caret.collapse(true)
    selection?.removeAllRanges()
    selection?.addRange(caret)
    savedRange.current = caret.cloneRange()
    onChange(normalizePersonalizationText(readTokenField(el)))
  }

  const cls = 'w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-xs bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-400 whitespace-pre-wrap break-words empty:before:content-[attr(data-placeholder)] empty:before:text-gray-400 empty:before:pointer-events-none'

  return (
    <div>
      <div className="flex items-center justify-between gap-1 mb-1">
        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400">{label}</label>
        {controls}
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={multiline}
        data-placeholder={placeholder}
        spellCheck={false}
        onFocus={() => { focused.current = true }}
        onBlur={() => {
          focused.current = false
          const el = ref.current
          if (!el) return
          const next = normalizePersonalizationText(readTokenField(el))
          onChange(next)
          /* Only re-render when a raw token (or alias) needs converting, so
             an ordinary blur does not destroy the caret position. */
          if (hasRawTokenText(el) || next !== value) {
            paintTokenField(el, next)
            savedRange.current = null
          }
        }}
        onInput={() => {
          const el = ref.current
          if (!el) return
          onChange(readTokenField(el))
          rememberCaret()
        }}
        onKeyUp={rememberCaret}
        onMouseUp={rememberCaret}
        onPaste={e => {
          e.preventDefault()
          const text = e.clipboardData.getData('text/plain')
          document.execCommand('insertText', false, text)
        }}
        onKeyDown={e => {
          if (!multiline && e.key === 'Enter') e.preventDefault()
        }}
        className={`${multiline ? 'min-h-[68px]' : 'min-h-[34px]'} cursor-text ${cls}`}
      />
      <PlaceholderSuggestionChips tokens={tokens} onInsert={insert} />
      {hint && <p className="text-xs text-gray-400 mt-1">{hint}</p>}
    </div>
  )
}
