import AnimatedSvg from '../ui/AnimatedSvg'

/** Empty state art: issue rows with a magnifier sweeping over them (as on Home). */
export default function SearchArt({ className = 'h-28 w-full max-w-60 shrink-0' }: { className?: string }) {
  return (
    <AnimatedSvg viewBox="0 0 240 130" className={className}>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(10 ${12 + i * 38})`}>
          <rect width="220" height="28" rx="7" strokeWidth="1.5" className={i === 1 ? 'fill-accent-soft stroke-accent' : 'fill-surface stroke-line'} />
          <circle cx="16" cy="14" r="4.5" className={i === 1 ? 'fill-success' : 'fill-line-strong'} />
          <rect x="28" y="9" width={80 + i * 22} height="4.5" rx="2" className={i === 1 ? 'fill-fg' : 'fill-line-strong'} />
          <rect x="28" y="17" width="50" height="3.5" rx="1.75" className="fill-line" />
        </g>
      ))}
      <g>
        <animateTransform attributeName="transform" type="translate" values="20 4; 150 40; 90 76; 20 4" dur="6s" repeatCount="indefinite" />
        <circle cx="30" cy="30" r="15" strokeWidth="3" className="fill-surface/40 stroke-level" />
        <line x1="41" y1="41" x2="52" y2="52" strokeWidth="4.5" strokeLinecap="round" className="stroke-level" />
      </g>
    </AnimatedSvg>
  )
}
