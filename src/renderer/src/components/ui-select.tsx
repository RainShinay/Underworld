import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown } from 'lucide-react'

export interface UiSelectOption<T extends string> {
  value: T
  label: string
  /** Короткая подпись справа: единицы, режим, версия. */
  hint?: string
}

interface UiSelectProps<T extends string> {
  value: T
  options: UiSelectOption<T>[]
  onChange: (value: T) => void
  ariaLabel?: string
  className?: string
  disabled?: boolean
  placeholder?: string
}

interface PanelPos {
  left: number
  top: number
  width: number
  up: boolean
}

const MAX_PANEL_HEIGHT = 282
const MIN_PANEL_WIDTH = 210
const GAP = 6

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value))

/**
 * Выпадающий список в стиле контекстного меню (ПКМ): та же плотная подложка,
 * строки с подсветкой и галочкой у выбранного пункта.
 *
 * Панель рендерится в portal и позиционируется fixed — её не режут
 * overflow-контейнеры карточек и панелей настроек. Клавиатура: ↑/↓, Home/End,
 * Enter/Space, Esc; фокус остаётся на триггере, поэтому панель не «убегает».
 */
export function UiSelect<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  disabled = false,
  placeholder = '—'
}: UiSelectProps<T>): React.ReactElement {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<PanelPos | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const rawId = useId()
  const baseId = rawId.replace(/[^a-zA-Z0-9_-]/g, '')
  const listId = 'ui-select-' + baseId
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value)
  )
  const selected = options[selectedIndex]

  const placePanel = useCallback((): void => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const width = Math.max(MIN_PANEL_WIDTH, rect.width)
    const panelHeight = panelRef.current
      ? panelRef.current.offsetHeight
      : Math.min(MAX_PANEL_HEIGHT, options.length * 38 + 12)
    const left = clamp(rect.left, 8, window.innerWidth - width - 8)
    const below = rect.bottom + GAP
    const up = below + panelHeight > window.innerHeight - 8
    const top = up ? Math.max(8, rect.top - panelHeight - GAP) : below
    setPos({ left, top, width, up })
  }, [options.length])

  const openPanel = useCallback((): void => {
    if (disabled) return
    setActive(selectedIndex)
    placePanel()
    setOpen(true)
  }, [disabled, placePanel, selectedIndex])

  const close = useCallback((focusTrigger = false): void => {
    setOpen(false)
    if (focusTrigger) {
      window.requestAnimationFrame(() => triggerRef.current?.focus())
    }
  }, [])

  // Реальная высота панели может отличаться от оценки — уточняем после рендера.
  useLayoutEffect(() => {
    if (!open) return
    placePanel()
  }, [open, options.length, placePanel])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      close()
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close(true)
      }
    }
    const onViewportChange = (event: Event): void => {
      const target = event.target
      if (panelRef.current && target instanceof Node && panelRef.current.contains(target)) return
      close()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
  }, [open, close])

  useEffect(() => {
    if (!open) return
    const list = listRef.current
    const node = list?.children[active] as HTMLElement | undefined
    node?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const choose = (option: UiSelectOption<T>): void => {
    if (option.value !== value) onChange(option.value)
    close(true)
  }

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) return
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        openPanel()
      }
      return
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive((current) => (current + 1) % options.length)
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((current) => (current - 1 + options.length) % options.length)
        break
      case 'Home':
        event.preventDefault()
        setActive(0)
        break
      case 'End':
        event.preventDefault()
        setActive(options.length - 1)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        if (options[active]) choose(options[active])
        break
      case 'Escape':
        event.preventDefault()
        close(true)
        break
      case 'Tab':
        close()
        break
      default:
        break
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        aria-activedescendant={open ? listId + '-opt-' + active : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openPanel())}
        onKeyDown={onTriggerKeyDown}
        className={
          'ui-select-trigger w-full flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--wash)] px-3.5 py-2.5 text-left text-sm text-[var(--text-1)] transition-colors hover:border-[var(--line-strong)] hover:bg-[var(--wash-hover)] focus:outline-none focus-visible:border-[var(--accent-line)] disabled:opacity-40 disabled:cursor-not-allowed ' +
          (open ? 'border-[var(--line-strong)] bg-[var(--wash-hover)] ' : '') +
          (className ?? '')
        }
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown
          size={15}
          className={
            'shrink-0 text-[var(--text-3)] transition-transform duration-200 ' +
            (open ? 'rotate-180' : '')
          }
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={panelRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              initial={{ opacity: 0, scale: 0.97, y: pos.up ? 4 : -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: pos.up ? 2 : -2 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
              className="ctx-menu fixed z-[130] rounded-xl overflow-hidden py-1.5"
              style={{
                left: pos.left,
                top: pos.top,
                width: pos.width,
                maxHeight: MAX_PANEL_HEIGHT
              }}
            >
              <div ref={listRef} className="overflow-y-auto" style={{ maxHeight: MAX_PANEL_HEIGHT }}>
                {options.map((option, index) => {
                  const isSelected = option.value === value
                  return (
                    <button
                      key={option.value}
                      id={listId + '-opt-' + index}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(option)}
                      className={
                        'w-full text-left px-3.5 py-2 text-sm flex items-center gap-2.5 transition-colors cursor-pointer ' +
                        (index === active
                          ? 'bg-[var(--wash-hover)] text-white '
                          : 'text-[var(--text-1)] ')
                      }
                    >
                      <span className="flex-1 truncate">{option.label}</span>
                      {option.hint && (
                        <span className="text-[11px] text-[var(--text-3)] shrink-0">
                          {option.hint}
                        </span>
                      )}
                      {isSelected && <Check size={14} className="text-[var(--accent)] shrink-0" />}
                    </button>
                  )
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}

export default UiSelect
