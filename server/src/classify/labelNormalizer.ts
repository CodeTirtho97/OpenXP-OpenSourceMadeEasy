import { labelDictionary, type LabelDictionary } from '../config/index.js';

/** Lowercase; `_ : / space` → `-`; drop other punctuation/emoji; collapse repeated `-`; trim `-`. */
export function normalizeLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[_:/\s]+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

const compiled = new WeakMap<LabelDictionary, { re: RegExp; canonical: string }[]>();

function patternsFor(dict: LabelDictionary) {
  let list = compiled.get(dict);
  if (!list) {
    list = dict.patterns.map((p) => ({ re: new RegExp(p.regex), canonical: p.canonical }));
    compiled.set(dict, list);
  }
  return list;
}

/**
 * Raw GitHub label names → canonical labels (deduped, first-seen order). Exact matches win over
 * patterns; labels that match nothing are dropped.
 */
export function normalizeLabels(raw: string[], dict: LabelDictionary = labelDictionary): string[] {
  const patterns = patternsFor(dict);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const label of raw) {
    const key = normalizeLabel(label);
    if (!key) continue;
    const canonical = dict.exact[key] ?? patterns.find((p) => p.re.test(key))?.canonical;
    if (canonical && !seen.has(canonical)) {
      seen.add(canonical);
      out.push(canonical);
    }
  }
  return out;
}
