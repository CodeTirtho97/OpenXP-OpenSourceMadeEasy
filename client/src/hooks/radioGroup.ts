import type { KeyboardEvent } from 'react'

const NEXT = new Set(['ArrowRight', 'ArrowDown'])
const PREV = new Set(['ArrowLeft', 'ArrowUp'])

/**
 * Keyboard support for a group of role="radio" buttons, as screen-reader users expect: arrows move and select
 * (wrapping round), Home and End jump to the ends. Put the returned handler on the role="radiogroup" element.
 */
export function radioKeys<T>(values: readonly T[], current: T, select: (v: T) => void) {
  return (e: KeyboardEvent<HTMLElement>) => {
    const last = values.length - 1
    const at = values.indexOf(current)
    let next: number
    if (NEXT.has(e.key)) next = at < 0 ? 0 : at === last ? 0 : at + 1
    else if (PREV.has(e.key)) next = at <= 0 ? last : at - 1
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = last
    else return
    e.preventDefault()
    select(values[next])
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
  }
}

/**
 * Roving tabindex: Tab enters the group once, on the checked option (or the first one when none is checked,
 * e.g. a custom weekly goal), and the arrows move within it.
 */
export function radioTabIndex<T>(values: readonly T[], current: T, value: T) {
  const target = values.includes(current) ? current : values[0]
  return value === target ? 0 : -1
}
