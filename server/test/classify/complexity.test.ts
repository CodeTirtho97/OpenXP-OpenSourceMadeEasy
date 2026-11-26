import { describe, it, expect } from 'vitest';
import { complexity } from '../../src/classify/complexity.js';

const issue = (over: Partial<{ labels: string[]; body: string; commentsCount: number }> = {}) => ({
  labels: [] as string[],
  body: '',
  commentsCount: 0,
  ...over,
});
const repo = (over: Partial<{ stars: number; contributorsCount: number }> = {}) => ({ stars: 0, ...over });

// Weights: labels .40, text .30, discussion .15, repoSize .15
describe('complexity', () => {
  it('uses the no-label default when there are no labels', () => {
    // label 50*.4 = 20, text (empty body → 10)*.3 = 3, discussion 0, repoSize 0
    expect(complexity(issue(), repo())).toBeCloseTo(23, 5);
  });

  it('uses the no-label default when labels exist but none have a value', () => {
    expect(complexity(issue({ labels: ['difficulty-easy', 'size-s'] }), repo())).toBeCloseTo(23, 5);
  });

  it('takes the highest label value, ignoring labels without one', () => {
    // good-first-issue 15, bug 45 → 45*.4 = 18, + text 3
    expect(complexity(issue({ labels: ['good-first-issue', 'bug', 'size-xs'] }), repo())).toBeCloseTo(21, 5);
  });

  it('scores a docs issue very low', () => {
    expect(complexity(issue({ labels: ['docs'] }), repo())).toBeCloseTo(5, 5); // 5*.4 + 10*.3
  });

  describe('text score', () => {
    const base = { labels: ['bug'] }; // label part is a constant 18
    const textPart = (body: string) => complexity(issue({ ...base, body }), repo()) - 18;

    it.each([
      [0, 10],
      [299, 10],
      [300, 30],
      [999, 30],
      [1000, 50],
      [2999, 50],
      [3000, 70],
      [20000, 70],
    ])('a %i-char body gets length score %i', (len, score) => {
      expect(textPart('x'.repeat(len)) / 0.3).toBeCloseTo(score, 5);
    });

    it('adds 10 for a stack trace (JS and Python styles)', () => {
      const js = 'Error\n    at doThing (/app/src/index.js:10:5)';
      const py = 'Traceback (most recent call last):\n  File "x"';
      expect(textPart(js) / 0.3).toBeGreaterThanOrEqual(20); // 10 length + 10 trace (+ file path)
      expect(textPart(py) / 0.3).toBeCloseTo(20, 5);
    });

    it('adds 5 per file path mentioned, capped at 20', () => {
      const one = textPart('see src/app.ts') / 0.3;
      const many = textPart('a.ts b.py c.go d.rs e.java f.rb g.php') / 0.3;
      expect(one).toBeCloseTo(15, 5);
      expect(many).toBeCloseTo(10 + 20, 5);
    });

    it('adds 10 per distinct hard keyword, capped at 30, case-insensitive, not double counting', () => {
      expect(textPart('A Race Condition here') / 0.3).toBeCloseTo(20, 5);
      expect(textPart('race condition race condition race condition') / 0.3).toBeCloseTo(20, 5);
      expect(
        textPart('race condition, deadlock, memory leak and a breaking change') / 0.3,
      ).toBeCloseTo(10 + 30, 5);
    });

    it('caps the text score at 100', () => {
      const body =
        'x'.repeat(4000) +
        ' at a (b.js:1:1) race condition deadlock memory leak a.ts b.ts c.ts d.ts e.ts f.ts';
      expect(complexity(issue({ ...base, body }), repo()) - 18).toBeCloseTo(100 * 0.3, 5);
    });
  });

  describe('discussion score', () => {
    const disc = (commentsCount: number, labels: string[] = ['bug']) =>
      (complexity(issue({ labels, commentsCount }), repo()) - 18 - 3) / 0.15;

    it('is 8 per comment, capped at 100', () => {
      expect(disc(0)).toBeCloseTo(0, 5);
      expect(disc(5)).toBeCloseTo(40, 5);
      expect(disc(50)).toBeCloseTo(100, 5);
    });
    it('adds 20 when the issue needs design discussion', () => {
      // needs-design has no label value, so "bug" must also be present to keep the label part at 18
      expect(disc(5, ['bug', 'needs-design'])).toBeCloseTo(60, 5);
    });
  });

  describe('repo size score', () => {
    const size = (r: Parameters<typeof repo>[0]) => (complexity(issue({ labels: ['bug'] }), repo(r)) - 18 - 3) / 0.15;

    it('grows with stars and contributors', () => {
      expect(size({ stars: 0 })).toBeCloseTo(0, 5);
      expect(size({ stars: 999 })).toBeCloseTo(45, 5); // log10(1000) * 15
      expect(size({ stars: 999, contributorsCount: 99 })).toBeCloseTo(45 + 20, 5); // + log10(100) * 10
    });
    it('treats unknown contributors as zero and caps at 100', () => {
      expect(size({ stars: 99 })).toBeCloseTo(30, 5);
      expect(size({ stars: 1_000_000, contributorsCount: 100_000 })).toBeCloseTo(100, 5);
    });
  });

  it('always stays within 0..100', () => {
    const wild = complexity(
      issue({ labels: ['breaking'], body: 'x'.repeat(9000) + ' deadlock race condition a.ts b.ts c.ts c.js', commentsCount: 500 }),
      repo({ stars: 1e9, contributorsCount: 1e7 }),
    );
    expect(wild).toBeLessThanOrEqual(100);
    expect(wild).toBeGreaterThan(80);
    expect(complexity(issue({ labels: ['typo'] }), repo())).toBeGreaterThanOrEqual(0);
  });
});
