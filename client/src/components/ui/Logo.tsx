/** The OpenXP mark: a level hexagon around </>. Spins one hex-turn when its parent (.group) is hovered. */
export default function Logo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={`${className} transition-transform duration-500 group-hover:rotate-[60deg]`}>
      <path d="M16 1.5 29 9v14l-13 7.5L3 23V9z" className="fill-accent-soft stroke-accent" strokeWidth="2" />
      <path d="m11 12-4 4 4 4M21 12l4 4-4 4M17.5 10l-3 12" fill="none" className="stroke-accent" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
