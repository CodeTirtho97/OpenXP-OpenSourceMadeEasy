import { Code2 } from 'lucide-react'
import { cx } from '../../utils/cx'

/**
 * Official language and tool logos from Devicon (MIT, https://devicon.dev), downloaded once into public/tech
 * (no third-party requests from visitors). The marks belong to their owners and are only used to name the technology.
 */
const FILE: Record<string, string> = {
  javascript: 'javascript',
  typescript: 'typescript',
  python: 'python',
  java: 'java',
  go: 'go',
  rust: 'rust',
  'c++': 'cplusplus',
  'c#': 'csharp',
  ruby: 'ruby',
  php: 'php',
  kotlin: 'kotlin',
  swift: 'swift',
  c: 'c',
  dart: 'dart',
  elixir: 'elixir',
  haskell: 'haskell',
  html: 'html',
  css: 'css',
  lua: 'lua',
  scala: 'scala',
  shell: 'shell',
  r: 'r',
  julia: 'julia',
  zig: 'zig',
  vue: 'vue',
  svelte: 'svelte',
  clojure: 'clojure',
  ocaml: 'ocaml',
  perl: 'perl',
  erlang: 'erlang',
  'f#': 'fsharp',
  // Frameworks and tools, by the server's ids (server/src/suggest/interests.ts)
  react: 'react',
  nextjs: 'nextjs',
  node: 'node',
  express: 'express',
  django: 'django',
  fastapi: 'fastapi',
  flask: 'flask',
  spring: 'spring',
  mongodb: 'mongodb',
  postgresql: 'postgresql',
  mysql: 'mysql',
  redis: 'redis',
  dockerfile: 'docker',
  kubernetes: 'kubernetes',
}
/** Plain black marks: turned white on the dark theme */
const MONO = new Set(['express', 'flask', 'nextjs', 'rust'])
/** Very dark colours: shown on a small light tile on the dark theme, keeping their real colours */
const DIM = new Set(['django', 'lua', 'perl', 'ocaml', 'mysql'])

export const hasLogo = (name: string) => name.toLowerCase() in FILE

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
