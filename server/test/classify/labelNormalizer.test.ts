import { describe, it, expect } from 'vitest';
import { normalizeLabels } from '../../src/classify/labelNormalizer.js';

describe('normalizeLabels', () => {
  it.each([
    [['Good First Issue'], ['good-first-issue']],
    [['E-easy', 'C-bug'], ['beginner', 'bug']],
    [['difficulty: medium'], ['difficulty-medium']],
    [['size/XS'], ['size-xs']],
    [['kind/feature'], ['enhancement']],
    [['random-label'], []],
    [['type: improvement', 'kind/regression'], ['enhancement', 'bug']],
    [['area/perf', 'security-issue', 'needs-tests'], ['performance', 'security', 'tests']],
    [['Status: Help Wanted', 'good for beginners'], ['help-wanted', 'beginner']],
    [['size: small', 'difficulty: intermediate', 'effort/large'], ['size-s', 'difficulty-medium', 'difficulty-hard']],
    [['code-quality', 'technical debt'], ['refactor']],
  ])('%j → %j', (raw, expected) => {
    expect(normalizeLabels(raw)).toEqual(expected);
  });

  it.each([
    ['good_first_issue', 'good-first-issue'],
    ['GOOD-FIRST-ISSUES', 'good-first-issue'],
    ['first-timers-only', 'good-first-issue'],
    ['🌱 good first issue', 'good-first-issue'],
    ['help wanted', 'help-wanted'],
    ['Contributions Welcome', 'help-wanted'],
    ['type: bug', 'bug'],
    ['Documentation', 'docs'],
    ['docs', 'docs'],
    ['area/docs', 'docs'],
    ['hard', 'difficulty-hard'],
    ['difficulty/high', 'difficulty-hard'],
    ['Level: Easy', 'difficulty-easy'],
    ['Perf', 'performance'],
    ['needs discussion', 'needs-design'],
    ['bug fix', 'bug'],
    ['PR welcome', 'help-wanted'],
    ['[Type] Documentation', 'docs'],
  ])('maps %j to %s', (raw, canonical) => {
    expect(normalizeLabels([raw])).toEqual([canonical]);
  });

  it('does not treat unrelated labels containing "doc" or priority words as docs/difficulty', () => {
    expect(normalizeLabels(['docker', 'dockerfile', 'priority: high', 'priority: low', 'high', 'low'])).toEqual([]);
  });

  it('dedupes, keeps first-seen order, and drops unknown labels', () => {
    expect(normalizeLabels(['Bug', 'kind/bug', 'whatever', 'docs', 'BUG'])).toEqual(['bug', 'docs']);
  });

  it('handles empty input and odd punctuation', () => {
    expect(normalizeLabels([])).toEqual([]);
    expect(normalizeLabels(['', '---', '  '])).toEqual([]);
    expect(normalizeLabels(['  Good   First   Issue  '])).toEqual(['good-first-issue']);
  });

  it('prefers exact matches over patterns ("easy" is a beginner label, "level: easy" is a difficulty label)', () => {
    expect(normalizeLabels(['easy'])).toEqual(['beginner']);
    expect(normalizeLabels(['level: easy'])).toEqual(['difficulty-easy']);
  });
});
