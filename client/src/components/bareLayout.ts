import { createContext, useContext, useEffect } from 'react'

/** Lets a page tell the Layout to hide its navigation (set by the Layout; a no-op outside it). */
export const BareLayoutContext = createContext<(bare: boolean) => void>(() => undefined)

/**
 * For the error and 404 screens: while mounted, the header shows only the logo and theme toggle and the footer
 * drops its links, so nothing points into pages that may be just as broken.
 */
export function useBareLayout() {
  const setBare = useContext(BareLayoutContext)
  useEffect(() => {
    setBare(true)
    return () => setBare(false)
  }, [setBare])
}
