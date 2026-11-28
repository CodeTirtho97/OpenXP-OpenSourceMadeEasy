import { cx } from '../../utils/cx'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

const BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-all duration-150 select-none disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:translate-y-0'
const VARIANT: Record<ButtonVariant, string> = {
  // A pressable "game button": a solid lower edge that collapses on click
  primary:
    'bg-accent text-accent-fg shadow-[0_3px_0_0_color-mix(in_oklab,var(--accent)_55%,black)] hover:bg-accent-hover hover:-translate-y-px active:translate-y-0.5 active:shadow-none',
  secondary: 'border border-line-strong bg-surface text-fg hover:border-accent hover:text-accent active:translate-y-px',
  ghost: 'text-muted hover:bg-surface-2 hover:text-fg',
  danger: 'border border-danger/40 bg-danger-soft text-danger hover:bg-danger hover:text-white active:translate-y-px',
}
const SIZE: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1 text-xs',
  md: 'px-3.5 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
}

/** Class string for anything that should look like a button (also used on <Link> and <a>). */
export const buttonClass = (variant: ButtonVariant = 'primary', size: ButtonSize = 'md', extra?: string) => cx(BASE, VARIANT[variant], SIZE[size], extra)
