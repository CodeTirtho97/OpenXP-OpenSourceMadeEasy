import { techDocs as defaultTechDocs } from '../config/index.js';

export type DocsLinkKind = 'contributing' | 'readme' | 'docsFolder' | 'language' | 'tech';

export interface DocsLink {
  kind: DocsLinkKind;
  title: string;
  url: string;
  /** Extra links (e.g. testing frameworks) shown under the main one. */
  extra?: { title: string; url: string }[];
  note?: string;
}

export interface DocsRepo {
  fullName: string;
  defaultBranch?: string | null;
  contributingUrl?: string | null;
  hasContributing?: boolean | null;
  hasDocsFolder?: boolean | null;
  languages?: { name?: string | null; bytes?: number | null }[] | null;
  primaryLanguage?: string | null;
  detectedTech?: string[] | null;
}

type TechDocs = typeof defaultTechDocs;

const TECH_TITLES: Record<string, string> = {
  nextjs: 'Next.js',
  node: 'Node.js',
  postgresql: 'PostgreSQL',
  mysql: 'MySQL',
  sqlite: 'SQLite',
  mongodb: 'MongoDB',
  'github-actions': 'GitHub Actions',
  fastapi: 'FastAPI',
};
const titleOf = (key: string) => TECH_TITLES[key] ?? key.charAt(0).toUpperCase() + key.slice(1);

function entry(kind: DocsLinkKind, key: string, docs: TechDocs[string]): DocsLink {
  const extra = [...(docs.reference ? [{ title: 'Reference', url: docs.reference }] : []), ...(docs.testing ?? []).map((u) => ({ title: 'Testing', url: u }))];
  return { kind, title: `${titleOf(key)} docs`, url: docs.docs, ...(extra.length ? { extra } : {}), ...(docs.note ? { note: docs.note } : {}) };
}

/**
 * Where to read before contributing (plan §12.1), in order: the repo's CONTRIBUTING guide, its README and
 * docs/ folder, official docs for its top 3 languages (by size), then docs for the tech it uses.
 */
export function docsLinksFor(repo: DocsRepo, docs: TechDocs = defaultTechDocs): DocsLink[] {
  const base = `https://github.com/${repo.fullName}`;
  const branch = repo.defaultBranch || 'HEAD';
  const links: DocsLink[] = [];

  if (repo.contributingUrl) links.push({ kind: 'contributing', title: 'Contributing guide', url: repo.contributingUrl });
  else if (repo.hasContributing) links.push({ kind: 'contributing', title: 'Contributing guide', url: `${base}/blob/${branch}/CONTRIBUTING.md` });
  links.push({ kind: 'readme', title: 'README', url: `${base}#readme` });
  if (repo.hasDocsFolder) links.push({ kind: 'docsFolder', title: 'Project docs folder', url: `${base}/tree/${branch}/docs` });

  const languages = [...(repo.languages ?? [])].sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0)).map((l) => l.name ?? '').filter(Boolean);
  if (languages.length === 0 && repo.primaryLanguage) languages.push(repo.primaryLanguage);
  const seen = new Set<string>();
  for (const lang of languages.slice(0, 3)) {
    if (docs[lang] && !seen.has(lang)) {
      seen.add(lang);
      links.push(entry('language', lang, docs[lang]));
    }
  }
  for (const tech of repo.detectedTech ?? []) {
    if (docs[tech] && !seen.has(tech)) {
      seen.add(tech);
      links.push(entry('tech', tech, docs[tech]));
    }
  }
  return links;
}
