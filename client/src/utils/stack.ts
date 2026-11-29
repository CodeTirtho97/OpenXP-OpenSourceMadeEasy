import type { ComponentType } from 'react'
import { BookOpen, Brush, Bug, FlaskConical, Palette, Shapes, Sparkles, Wrench, type LucideProps } from 'lucide-react'

/**
 * The one list of languages, kinds of work and their names, shared by Settings ("your stack") and Explore's search
 * panel, so both always offer the same choices in the same order.
 */

/** Shown as chips in both places, most common first */
export const POPULAR_LANGUAGES = ['JavaScript', 'TypeScript', 'Python', 'Java', 'Go', 'Rust', 'C++', 'C#', 'Ruby', 'PHP', 'Kotlin', 'Swift']
/** Suggestions for Settings' "add another" box; once added they show in Explore too (via the player's languages) */
export const MORE_LANGUAGES = ['C', 'Dart', 'Elixir', 'Haskell', 'HTML', 'CSS', 'Lua', 'Scala', 'Shell', 'R', 'Julia', 'Zig', 'Vue', 'Svelte', 'Clojure', 'OCaml', 'Perl', 'Erlang', 'F#']

/** Frameworks and tools the server can detect in a repo (ids match server/src/suggest/interests.ts). Anything else it
 * detects (e.g. github-actions, which nearly every repo has) is not shown as a tag. */
export const TECH_STACK: { id: string; name: string }[] = [
  { id: 'react', name: 'React' },
  { id: 'nextjs', name: 'Next.js' },
  { id: 'node', name: 'Node.js' },
  { id: 'express', name: 'Express' },
  { id: 'django', name: 'Django' },
  { id: 'fastapi', name: 'FastAPI' },
  { id: 'flask', name: 'Flask' },
  { id: 'spring', name: 'Spring' },
  { id: 'mongodb', name: 'MongoDB' },
  { id: 'postgresql', name: 'PostgreSQL' },
  { id: 'mysql', name: 'MySQL' },
  { id: 'redis', name: 'Redis' },
  { id: 'Dockerfile', name: 'Docker' },
  { id: 'kubernetes', name: 'Kubernetes' },
]
const TECH_NAME = new Map(TECH_STACK.map((t) => [t.id.toLowerCase(), t.name]))
/** The display name of a detected framework or tool, or null for ones not worth showing. */
export const techName = (id: string) => TECH_NAME.get(id.toLowerCase()) ?? null

/** Kinds of work (ids match server/src/suggest/interests.ts), matched against issue labels on the server */
export const WORK_KINDS: { id: string; name: string; blurb: string; icon: ComponentType<LucideProps> }[] = [
  { id: 'docs', name: 'Docs', blurb: 'Guides, READMEs, typos', icon: BookOpen },
  { id: 'bugs', name: 'Bug fixes', blurb: 'Find it, fix it', icon: Bug },
  { id: 'features', name: 'Features', blurb: 'Build something new', icon: Sparkles },
  { id: 'tests', name: 'Tests', blurb: 'Cover what’s missing', icon: FlaskConical },
  { id: 'cleanup', name: 'Cleanup', blurb: 'Refactors, speed-ups', icon: Brush },
  { id: 'ui', name: 'UI & design', blurb: 'Layouts, styles, accessibility', icon: Palette },
  { id: 'tooling', name: 'Build & tooling', blurb: 'CI, builds, dependencies', icon: Wrench },
]

/** Explore's catch-all work filter: issues that fit none of the kinds (never a Settings preference). */
export const OTHER_WORK = { id: 'other', name: 'Other', blurb: 'No kind label, and the title doesn’t say', icon: Shapes }

/**
 * Explore's language chips, matching Settings: the popular ones in the same order, then any the player added in
 * Settings, then anything else already selected (e.g. from a shared search link).
 */
export function languageChoices(mine: string[], selected: string[] = []): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const l of [...POPULAR_LANGUAGES, ...mine, ...selected]) {
    const key = l.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(l)
    }
  }
  return out
}
