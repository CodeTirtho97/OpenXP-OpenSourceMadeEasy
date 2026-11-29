import { Code2 } from 'lucide-react'
import { cx } from '../../utils/cx'
import { FILE } from './techLogos'

/** Plain black marks: turned white on the dark theme */
const MONO = new Set(['express', 'flask', 'nextjs', 'rust'])
/** Very dark colours: shown on a small light tile on the dark theme, keeping their real colours */
const DIM = new Set(['django', 'lua', 'perl', 'ocaml', 'mysql'])

/** The technology's official logo, or a neutral code icon for anything without one. Decorative (the name is always written next to it). */
export default function TechLogo({ name, className = 'h-4 w-4' }: { name: string; className?: string }) {
  const file = FILE[name.toLowerCase()]
  if (!file) return <Code2 aria-hidden className={cx(className, 'text-muted')} />
  return (
    <img
      src={`/tech/${file}.svg`}
      alt=""
      aria-hidden
      loading="lazy"
      draggable={false}
      className={cx(className, 'shrink-0 object-contain', MONO.has(file) && 'dark:invert', DIM.has(file) && 'dark:rounded-[3px] dark:bg-white/90 dark:p-px')}
    />
  )
}
