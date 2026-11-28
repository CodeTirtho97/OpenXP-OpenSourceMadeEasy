import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'
import { cx } from '../../utils/cx'
import Tooltip from './Tooltip'

/**
 * Light/dark switch. Hovering previews the mode you'd switch to: the current icon slides up and out while the
 * other one rises in (gold sun for light, moon for dark). The tooltip says what a click does.
 */
export default function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  const label = dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'
  // The icon for the current mode sits in the middle; the other waits below and rises in on hover
  const icon = (shows: 'now' | 'next') =>
    cx(
      'absolute h-4 w-4 transition-all duration-300 ease-out',
      shows === 'now'
        ? 'translate-y-0 rotate-0 opacity-100 group-hover:-translate-y-6 group-hover:-rotate-45 group-hover:opacity-0 group-focus-visible:-translate-y-6 group-focus-visible:opacity-0'
        : 'translate-y-6 rotate-45 opacity-0 group-hover:translate-y-0 group-hover:rotate-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100',
    )

  return (
    <Tooltip content={label}>
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        className={cx(
          'group relative grid h-9 w-9 place-items-center overflow-hidden rounded-lg border border-line text-muted transition-all duration-300 active:scale-90',
          dark ? 'hover:border-xp/60 hover:bg-xp-soft hover:text-xp hover:shadow-[0_0_18px_-6px_var(--xp)]' : 'hover:border-level/60 hover:bg-level-soft hover:text-level hover:shadow-[0_0_18px_-6px_var(--level)]',
        )}
      >
        {dark ? (
          <>
            <Moon aria-hidden className={icon('now')} />
            <Sun aria-hidden className={icon('next')} />
          </>
        ) : (
          <>
            <Sun aria-hidden className={icon('now')} />
            <Moon aria-hidden className={icon('next')} />
          </>
        )}
      </button>
    </Tooltip>
  )
}
