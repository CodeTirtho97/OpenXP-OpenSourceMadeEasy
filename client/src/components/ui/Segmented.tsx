import { cx } from '../../utils/cx'

/** One row of mutually exclusive options (a radio group that looks like a joined switch). */
export default function Segmented<T extends string | number | null>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-line bg-bg p-0.5">
      {options.map(([v, text]) => {
        const on = v === value
        return (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className={cx('flex-1 rounded-md px-2 py-1 font-mono text-xs font-semibold transition-all', on ? 'bg-accent text-accent-fg shadow-sm' : 'text-muted hover:text-fg')}
          >
            {text}
          </button>
        )
      })}
    </div>
  )
}
