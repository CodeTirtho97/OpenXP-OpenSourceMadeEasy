/**
 * Optional "stack" preferences besides languages (Settings → Your stack). They nudge the fit score:
 * - tech: frameworks and tools, matched against each repo's detected tech (config/tech-detection.json)
 * - work: kinds of task, matched against an issue's normalised labels (config/label-dictionary.json)
 */
export const TECH = ['react', 'nextjs', 'node', 'express', 'django', 'fastapi', 'flask', 'spring', 'mongodb', 'postgresql', 'mysql', 'redis', 'Dockerfile', 'kubernetes'] as const;
export type TechId = (typeof TECH)[number];

/** Short names for reasons ("uses React") */
export const TECH_NAME: Record<TechId, string> = {
  react: 'React',
  nextjs: 'Next.js',
  node: 'Node.js',
  express: 'Express',
  django: 'Django',
  fastapi: 'FastAPI',
  flask: 'Flask',
  spring: 'Spring',
  mongodb: 'MongoDB',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  redis: 'Redis',
  Dockerfile: 'Docker',
  kubernetes: 'Kubernetes',
};

export const WORK = ['docs', 'bugs', 'features', 'tests', 'cleanup'] as const;
export type WorkId = (typeof WORK)[number];

/** Which normalised labels count as each kind of work, and the reason shown on a match */
export const WORK_MATCH: Record<WorkId, { labels: string[]; docsOnly?: boolean; reason: string }> = {
  docs: { labels: ['docs', 'typo'], docsOnly: true, reason: 'docs work' },
  bugs: { labels: ['bug'], reason: 'a bug fix' },
  features: { labels: ['enhancement'], reason: 'a new feature' },
  tests: { labels: ['tests'], reason: 'writing tests' },
  cleanup: { labels: ['refactor', 'performance'], reason: 'code cleanup' },
};
