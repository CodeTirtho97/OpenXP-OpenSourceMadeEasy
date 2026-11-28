import { useState, type ComponentType } from 'react'
import { Globe, type LucideProps } from 'lucide-react'
import { cx } from '../../utils/cx'
import { logoFor } from './logos'

/** A site's own icon on a tile; falls back to an icon when we don't have one (or it fails to load). */
export default function SiteLogo({ url, fallback: Fallback = Globe, size = 'md' }: { url: string; fallback?: ComponentType<LucideProps>; size?: 'md' | 'lg' }) {
  const src = logoFor(url)
  const [broken, setBroken] = useState(false)
  const box = size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-11 w-11 rounded-xl'
  const img = size === 'lg' ? 'h-8 w-8' : 'h-6 w-6'
  return (
    <span aria-hidden className={cx('grid shrink-0 place-items-center bg-white/90 shadow-sm ring-1 ring-line transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3', box, (!src || broken) && 'bg-surface-2')}>
      {src && !broken ? <img src={src} alt="" className={cx(img, 'rounded-md object-contain')} loading="lazy" onError={() => setBroken(true)} /> : <Fallback className={cx(img, 'text-muted')} />}
    </span>
  )
}
