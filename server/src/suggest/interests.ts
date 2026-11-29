/**
 * Optional "stack" preferences besides languages (Settings → Your stack). They nudge the fit score:
 * - tech: frameworks and tools, matched against each repo's detected tech (config/tech-detection.json)
 * - work: kinds of task, from an issue's labels or, failing that, its title (see workKinds)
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

export const WORK = ['docs', 'bugs', 'features', 'tests', 'cleanup', 'ui', 'tooling'] as const;
export type WorkId = (typeof WORK)[number];

/** The Explore work filter also has "other": issues that fit none of the kinds. It's never a preference. */
export const WORK_FILTERS = [...WORK, 'other'] as const;
export type WorkFilter = (typeof WORK_FILTERS)[number];

/**
 * How each kind of work is recognised: normalised labels first (and raw label names, for kinds the label dictionary
 * doesn't cover), then, when no label says, words in the title. The reason is shown on a match.
 */
export const WORK_MATCH: Record<WorkId, { labels: string[]; rawLabel?: RegExp; docsOnly?: boolean; title: RegExp; reason: string }> = {
  docs: {
    labels: ['docs', 'typo'],
    docsOnly: true,
    title: /\b(docs?|documentation|readme|typos?|tutorials?|guides?|spelling|grammar|docstrings?|jsdoc|changelog)\b/,
    reason: 'docs work',
  },
  bugs: {
    labels: ['bug'],
    title: /\b(bugs?|fix(es|ed)?|crash(es|ing)?|errors?|exceptions?|fails?|failing|failure|broken|wrong|incorrect|regression|panics?|not working|doesn'?t work|can'?t|cannot|unable)\b/,
    reason: 'a bug fix',
  },
  features: {
    labels: ['enhancement'],
    title: /\b(add|adds|adding|support|allow|implement|introduce|enable|feature|new|option to|ability to|request)\b/,
    reason: 'a new feature',
  },
  tests: { labels: ['tests'], title: /\b(tests?|testing|unit tests?|coverage|e2e|specs?|flaky)\b/, reason: 'writing tests' },
  cleanup: {
    labels: ['refactor', 'performance'],
    title: /\b(refactor\w*|clean ?up|rename|unused|dead code|simplif\w*|deprecat\w*|lint(er|ing)?|performance|slow|speed ?up|optimi[sz]\w*|tidy|duplicat\w*)\b/,
    reason: 'code cleanup',
  },
  ui: {
    labels: [],
    rawLabel: /\b(ui|ux|design|css|frontend|front-end|styling|a11y|accessibility)\b/,
    title: /\b(ui|ux|css|styles?|styling|layout|design|buttons?|modal|dark mode|light mode|theme|responsive|mobile view|icons?|fonts?|colou?rs?|alignment|misaligned|a11y|accessib\w*|screen reader|tooltip|navbar|sidebar|dropdown)\b/,
    reason: 'UI work',
  },
  tooling: {
    labels: [],
    rawLabel: /\b(ci|build|dependencies|deps|tooling|infra|infrastructure|devops|github[ -]actions|docker|packaging)\b/,
    title: /\b(ci|workflows?|github actions?|build|docker\w*|deps|dependenc\w*|bump|upgrade|eslint|prettier|webpack|vite|pipeline|release|makefile|tooling|devcontainer|pre-commit|lockfile|npm|pip|gradle|cargo)\b/,
    reason: 'tooling work',
  },
};

/**
 * The kinds of work an issue is, for the Explore filter and the fit score: what its labels say, else what its title
 * says, else "other". Worked out once when an issue is classified and stored on it (`work`).
 */
export function workKinds(issue: { labels?: string[] | null; rawLabels?: string[] | null; isDocsOnly?: boolean | null; title?: string | null }): WorkFilter[] {
  const labels = issue.labels ?? [];
  const raw = (issue.rawLabels ?? []).map((l) => l.toLowerCase());
  const byLabel = WORK.filter((w) => {
    const m = WORK_MATCH[w];
    return m.labels.some((l) => labels.includes(l)) || (m.docsOnly && issue.isDocsOnly) || (m.rawLabel && raw.some((l) => m.rawLabel!.test(l)));
  });
  if (byLabel.length) return byLabel;
  const title = (issue.title ?? '').toLowerCase();
  let byTitle = WORK.filter((w) => WORK_MATCH[w].title.test(title));
  // "Fix typo in README" is docs work, not a bug fix
  if (byTitle.includes('docs')) byTitle = byTitle.filter((w) => w !== 'bugs');
  return byTitle.length ? byTitle : ['other'];
}
