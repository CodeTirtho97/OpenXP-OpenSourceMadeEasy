import { workKinds } from '../../src/suggest/interests.js';
import { describe, it, expect } from 'vitest';
import { competitionScore, effectivePoints, fitScore, humanizeHours, type FitIssue } from '../../src/suggest/fit.js';

const issue = (over: Partial<FitIssue> = {}, repo: FitIssue['repo'] = {}): FitIssue => ({
  level: 3,
  basePoints: 80,
  commentsCount: 0,
  claimComments: 0,
  linkedPrAttempts: 0,
  repo: { primaryLanguage: 'Java', topLanguages: ['Java', 'Kotlin'], health: 100, medianReplyHours: 0, stars: 1000, ...repo },
  ...over,
});

describe('fitScore', () => {
  it('is 1.0 for a perfect match', () => {
    expect(fitScore(issue(), { userLevel: 3, prefs: ['java'] }).fit).toBe(1);
  });

  it('weights language .30, health .25, level .20, competition .15, reply .10', () => {
    const r = fitScore(issue({ level: 4, commentsCount: 5 }, { primaryLanguage: 'Go', topLanguages: ['Go', 'Java'], health: 60, medianReplyHours: 168 }), { userLevel: 3, prefs: ['Java'] });
    expect(r.parts).toEqual({ language: 0.5, health: 0.6, levelMatch: 0.5, competition: 0.5, reply: 0.5, interest: 0 });
    expect(r.fit).toBeCloseTo(0.3 * 0.5 + 0.25 * 0.6 + 0.2 * 0.5 + 0.15 * 0.5 + 0.1 * 0.5, 3);
  });

  it('uses neutral values when health or reply time are unknown', () => {
    const r = fitScore(issue({}, { health: null, medianReplyHours: null }), { userLevel: 3, prefs: [] });
    expect(r.parts.health).toBe(0.5);
    expect(r.parts.reply).toBe(0.3);
    expect(r.parts.language).toBe(0);
  });

  it('levels below the next one get 0.3', () => {
    expect(fitScore(issue({ level: 1 }), { userLevel: 3, prefs: [] }).parts.levelMatch).toBe(0.3);
  });

  it('explains itself with up to 3 reasons, strongest first', () => {
    const r = fitScore(issue({}, { medianReplyHours: 30 }), { userLevel: 3, prefs: ['Java'] });
    expect(r.whyChips).toEqual(['Java match', 'very healthy repo', 'right at your level']);
    expect(fitScore(issue({ commentsCount: 9, level: 5 }, { primaryLanguage: 'Go', topLanguages: [], health: 40, medianReplyHours: 2 }), { userLevel: 3, prefs: ['Java'] }).whyChips).toEqual([
      'maintainers reply in ~2 hours',
    ]);
  });

  it('adds a bonus and a reason for a matching framework/tool and kind of work', () => {
    const base = issue({ labels: ['bug'], level: 4 }, { primaryLanguage: 'Go', topLanguages: [], health: 40, medianReplyHours: null, detectedTech: ['react', 'node'] })
    const plain = fitScore(base, { userLevel: 3, prefs: [] })
    const tuned = fitScore(base, { userLevel: 3, prefs: [], tech: ['react'], work: ['bugs'] })
    expect(tuned.parts.interest).toBeCloseTo(0.18, 5)
    expect(tuned.fit).toBeCloseTo(plain.fit + 0.18, 3)
    expect(tuned.whyChips.slice(0, 2)).toEqual(['uses React', 'a bug fix'])
  })

  it('counts docs-only issues as docs work, and ignores interests that do not match', () => {
    const docs = issue({ labels: [], isDocsOnly: true }, { detectedTech: [] })
    expect(fitScore(docs, { userLevel: 3, prefs: [], work: ['docs'] }).whyChips).toContain('docs work')
    expect(fitScore(docs, { userLevel: 3, prefs: [], tech: ['django'], work: ['tests'] }).parts.interest).toBe(0)
  })
});

describe('effectivePoints', () => {
  it('is base × repo multiplier, halved below your level', () => {
    expect(effectivePoints(issue(), 3)).toEqual({ points: 80, multiplier: 1, belowLevel: false });
    expect(effectivePoints(issue({}, { stars: 8000 }), 3).points).toBe(120);
    expect(effectivePoints(issue({}, { stars: 50 }), 3).points).toBe(40);
    expect(effectivePoints(issue({ level: 2, basePoints: 70 }), 3)).toEqual({ points: 35, multiplier: 1, belowLevel: true });
  });
});

describe('helpers', () => {
  it('competitionScore weights claims and PRs', () => {
    expect(competitionScore({ commentsCount: 3, claimComments: 1, linkedPrAttempts: 1 })).toBe(3 + 2 + 3);
  });
  it.each([
    [0.5, 'under an hour'],
    [1, '1 hour'],
    [20, '20 hours'],
    [48, '2 days'],
  ])('humanizeHours(%f) = %s', (h, text) => {
    expect(humanizeHours(h)).toBe(text);
  });
});

describe('workKinds: what kind of work an issue is', () => {
  it('labels decide first, including raw label names the dictionary does not cover', () => {
    expect(workKinds({ labels: ['bug'], title: 'Add a dark mode' })).toEqual(['bugs']);
    expect(workKinds({ labels: [], isDocsOnly: true, title: 'x' })).toEqual(['docs']);
    expect(workKinds({ labels: ['good-first-issue'], rawLabels: ['UI/UX'], title: 'x' })).toEqual(['ui']);
    expect(workKinds({ labels: [], rawLabels: ['dependencies'], title: 'x' })).toEqual(['tooling']);
  });
  it('without a kind label, the title decides', () => {
    expect(workKinds({ labels: ['good-first-issue'], title: 'App crashes when the list is empty' })).toEqual(['bugs']);
    expect(workKinds({ labels: ['help-wanted'], title: 'Add support for YAML config' })).toEqual(['features']);
    expect(workKinds({ labels: [], title: 'Fix typo in README' })).toEqual(['docs']); // docs, not a bug fix
    expect(workKinds({ labels: [], title: 'Increase test coverage for the parser' })).toEqual(['tests']);
    expect(workKinds({ labels: [], title: 'Refactor the auth module' })).toEqual(['cleanup']);
    expect(workKinds({ labels: [], title: 'Navbar is misaligned on mobile' })).toEqual(['ui']);
    expect(workKinds({ labels: [], title: 'Bump eslint and set up CI workflow' })).toEqual(['tooling']);
  });
  it('anything else is "other"', () => {
    expect(workKinds({ labels: ['good-first-issue'], title: 'Translate the landing page into Spanish' })).toEqual(['other']);
    expect(workKinds({})).toEqual(['other']);
  });
});
