// Official site icons, downloaded once into public/logos (no third-party requests from visitors).
// Keyed by the site's main domain; sub-sites map to their parent below.
const FILES: Record<string, string> = {
  'catb.org': 'catb.org.png',
  'cbea.ms': 'cbea.ms.png',
  'choosealicense.com': 'choosealicense.com.png',
  'conventionalcommits.org': 'conventionalcommits.org.jpg',
  'git-scm.com': 'git-scm.com.png',
  'github.com': 'github.com.png',
  'goodfirstissue.dev': 'goodfirstissue.dev.png',
  'google.com': 'google.com.png',
  'gssoc.girlscript.org': 'gssoc.girlscript.org.png',
  'jvns.ca': 'jvns.ca.png',
  'learngitbranching.js.org': 'learngitbranching.js.org.png',
  'missing.csail.mit.edu': 'missing.csail.mit.edu.png',
  'mozilla.org': 'mozilla.org.png',
  'ohshitgit.com': 'ohshitgit.com.png',
  'opensource.guide': 'opensource.guide.png',
  'semver.org': 'semver.org.png',
  'summerofcode.withgoogle.com': 'summerofcode.withgoogle.com.png',
  'ubuntu.com': 'ubuntu.com.png',
  'up-for-grabs.net': 'up-for-grabs.net.png',
}
// Sub-sites that use their parent's icon
const ALIASES: Record<string, string> = {
  'docs.github.com': 'github.com',
  'skills.github.com': 'github.com',
  'google.github.io': 'google.com',
  'bugzilla.mozilla.org': 'mozilla.org',
}

// Icons drawn in white (made for dark backgrounds): shown on a dark tile so they don't vanish on white
const DARK_TILE = new Set(['opensource.guide'])

/** The site's display domain, e.g. "docs.github.com". */
export const domainOf = (url: string) => new URL(url).hostname.replace(/^www\./, '')

/** Path of the site's icon, or null when we don't have one (the caller shows a fallback). */
export function logoFor(url: string): string | null {
  const d = domainOf(url)
  const file = FILES[ALIASES[d] ?? d]
  return file ? `/logos/${file}` : null
}

/** True when the site's icon is white and needs a dark tile behind it. */
export function needsDarkTile(url: string): boolean {
  const d = domainOf(url)
  return DARK_TILE.has(ALIASES[d] ?? d)
}
