import { describe, it, expect } from 'vitest';
import { levelFor, minPointsFor, progress } from '../../src/scoring/levels.js';

describe('levelFor', () => {
  it.each([
    [-5, 1],
    [0, 1],
    [99, 1],
    [100, 2],
    [299, 2],
    [300, 3],
    [699, 3],
    [700, 4],
    [1499, 4],
    [1500, 5],
    [2999, 5],
    [3000, 6],
    [5999, 6],
    [6000, 7],
    [1_000_000, 7],
  ])('%i points → level %i', (points, level) => {
    expect(levelFor(points)).toBe(level);
  });
});

describe('minPointsFor', () => {
  it('returns the threshold of a level', () => {
    expect(minPointsFor(1)).toBe(0);
    expect(minPointsFor(3)).toBe(300);
    expect(minPointsFor(7)).toBe(6000);
  });
  it('throws for an unknown level', () => {
    expect(() => minPointsFor(8)).toThrow();
  });
});

describe('progress', () => {
  it('starts at 0% in Rookie', () => {
    expect(progress(0)).toEqual({ level: 1, name: 'Rookie', nextLevel: 2, nextName: 'Explorer', pointsNeeded: 100, percent: 0 });
  });
  it('reports the distance to the next level', () => {
    expect(progress(40)).toMatchObject({ level: 1, pointsNeeded: 60, percent: 40 });
  });
  it('restarts the bar at each level threshold', () => {
    expect(progress(100)).toMatchObject({ level: 2, name: 'Explorer', nextLevel: 3, pointsNeeded: 200, percent: 0 });
    expect(progress(200)).toMatchObject({ level: 2, pointsNeeded: 100, percent: 50 });
  });
  it('is full at the top level', () => {
    expect(progress(6000)).toEqual({ level: 7, name: 'Expert', nextLevel: null, nextName: null, pointsNeeded: 0, percent: 100 });
    expect(progress(9999)).toMatchObject({ level: 7, percent: 100 });
  });
  it('treats negative points as zero', () => {
    expect(progress(-10)).toMatchObject({ level: 1, percent: 0, pointsNeeded: 100 });
  });
});
