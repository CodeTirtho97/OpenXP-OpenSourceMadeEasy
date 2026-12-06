/** The search key of one user's watched repos (their own list, so not shared like a language search). */
export const watchKey = (userId: unknown) => `watch|${String(userId)}`;

export interface FetchFilters {
  languages: string[];
  minStars: number;
  topics: string[];
}

function cleanList(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const clean = v.trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.sort();
}

/** Lower-cased, de-duplicated, sorted: the same search always gets the same key. */
export function normalizeFilters(f: FetchFilters): FetchFilters {
  return {
    languages: cleanList(f.languages),
    minStars: Math.max(0, Math.floor(f.minStars || 0)),
    topics: cleanList(f.topics),
  };
}

/** e.g. `lang=java,python|minStars=100|topics=` */
export function buildSearchKey(filters: FetchFilters): string {
  const f = normalizeFilters(filters);
  return `lang=${f.languages.join(',')}|minStars=${f.minStars}|topics=${f.topics.join(',')}`;
}
