/**
 * Dev-only calibration for the classifier (plan §9.5). Not part of CI.
 *
 *   npm run calibrate             fetch ~250 real issues from GitHub (needs GITHUB_TOKEN), save them
 *                                 to test/fixtures/calibration/issues.json, then print the report
 *   npm run calibrate -- --offline   skip GitHub and report on the saved fixtures
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyIssue } from '../src/classify/index.js';
import { createGitHubClient } from '../src/github/client.js';
import { batchReposByQueryLength, issueSearchQuery, repoSearchQuery } from '../src/github/queries.js';
import { classifierConfig, levelsConfig } from '../src/config/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.resolve(here, '../test/fixtures/calibration/issues.json');
const LANGUAGES = ['JavaScript', 'TypeScript', 'Python', 'Java', 'Go'];
// Star strata so the sample covers small, mid-size and huge repos (a plain search is dominated by giants).
const STAR_STRATA: [number, number | undefined][] = [[50, 300], [300, 2000], [2000, 10000], [10000, undefined]];
const REPOS_PER_STRATUM = 2;
const TARGET_ISSUES = 320;
const MAX_ISSUES_PER_REPO = 8;
// GitHub search allows 30 requests/minute: pace the calls.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PACE_MS = 2200;

interface SampleIssue {
  repo: { fullName: string; stars: number; contributorsCount: number | null };
  number: number;
  title: string;
  labels: string[];
  body: string;
  commentsCount: number;
}

async function fetchSamples(): Promise<SampleIssue[]> {
  try {
    process.loadEnvFile(path.resolve(here, '../../.env'));
  } catch {
    /* rely on the environment */
  }
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('Set GITHUB_TOKEN (any read-only token) to fetch samples, or use --offline.');
  const gh = createGitHubClient({ token });
  const pushedAfter = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  // 1. Repos of very different sizes per language: spread picks across the star-sorted results.
  const repos = new Map<string, { fullName: string; stars: number }>();
  for (const language of LANGUAGES) {
    for (const [minStars, maxStars] of STAR_STRATA) {
      const res = await gh.searchRepos(repoSearchQuery({ language, minStars, maxStars, pushedAfter, qualifier: 'good-first-issues' }));
      await sleep(PACE_MS);
      const items = res.items;
      for (let i = 0; i < REPOS_PER_STRATUM && items.length > 0; i++) {
        const pick = items[Math.floor((i * items.length) / REPOS_PER_STRATUM)];
        repos.set(pick.full_name, { fullName: pick.full_name, stars: pick.stargazers_count });
      }
    }
    console.log(`  ${language}: done (${repos.size} repos so far)`);
  }

  // 2. Open, unassigned issues in those repos.
  const byRepo = new Map<string, SampleIssue[]>();
  for (const batch of batchReposByQueryLength([...repos.keys()], 240)) {
    const res = await gh.searchIssues(issueSearchQuery(batch));
    await sleep(PACE_MS);
    for (const item of res.items) {
      if (item.pull_request) continue;
      const fullName = item.repository_url.split('/repos/')[1];
      const repo = repos.get(fullName);
      if (!repo) continue;
      const list = byRepo.get(fullName) ?? [];
      if (list.length >= MAX_ISSUES_PER_REPO) continue;
      list.push({
        repo: { fullName, stars: repo.stars, contributorsCount: null },
        number: item.number,
        title: item.title,
        labels: item.labels.map((l) => (typeof l === 'string' ? l : (l.name ?? ''))).filter(Boolean),
        body: (item.body ?? '').slice(0, 3000), // 3000 keeps the longest length bucket intact
        commentsCount: item.comments,
      });
      byRepo.set(fullName, list);
    }
  }

  // 3. Contributor counts (one cheap call per repo that has issues).
  const issues: SampleIssue[] = [];
  for (const [fullName, list] of byRepo) {
    const [owner, name] = fullName.split('/');
    const contributors = await gh.getContributorsCount(owner, name).catch(() => null);
    for (const issue of list) issue.repo.contributorsCount = contributors;
    issues.push(...list);
    if (issues.length >= TARGET_ISSUES) break;
  }
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(issues, null, 1));
  console.log(`Saved ${issues.length} issues from ${byRepo.size} repos to test/fixtures/calibration/issues.json`);
  return issues;
}

function report(issues: SampleIssue[]) {
  const rows = issues.map((i) => ({
    i,
    c: classifyIssue(
      { rawLabels: i.labels, body: i.body, commentsCount: i.commentsCount },
      { stars: i.repo.stars, contributorsCount: i.repo.contributorsCount, isPractice: false },
    ),
  }));
  const n = rows.length;
  const pct = (x: number) => `${((100 * x) / n).toFixed(0)}%`;

  console.log(`\n=== Calibration report: ${n} issues from ${new Set(issues.map((i) => i.repo.fullName)).size} repos ===`);
  console.log(`Weights: ${JSON.stringify(classifierConfig.weights)}  no-label default: ${classifierConfig.noLabelDefault}`);

  const mean = rows.reduce((s, r) => s + r.c.complexity, 0) / n;
  console.log(`\nComplexity C: mean ${mean.toFixed(1)}, min ${Math.min(...rows.map((r) => r.c.complexity)).toFixed(1)}, max ${Math.max(...rows.map((r) => r.c.complexity)).toFixed(1)}`);
  const hist = new Array(10).fill(0);
  for (const r of rows) hist[Math.min(9, Math.floor(r.c.complexity / 10))]++;
  hist.forEach((count, b) => console.log(`  ${String(b * 10).padStart(3)}-${String(b * 10 + 9).padEnd(3)} ${'#'.repeat(Math.round((count / n) * 80))} ${count}`));

  console.log('\nLevel × tier (count):');
  console.log('  Level            EASY  MEDIUM  HARD   total  share');
  for (const lv of levelsConfig.levels) {
    const of = (t: string) => rows.filter((r) => r.c.level === lv.level && r.c.tier === t).length;
    const total = rows.filter((r) => r.c.level === lv.level).length;
    console.log(`  L${lv.level} ${lv.name.padEnd(12)} ${String(of('EASY')).padStart(5)} ${String(of('MEDIUM')).padStart(7)} ${String(of('HARD')).padStart(5)} ${String(total).padStart(7)} ${pct(total).padStart(6)}`);
  }
  const high = rows.filter((r) => r.c.level >= 5).length;
  console.log(`\nLevels 5–7 share: ${pct(high)}   |   maintainer-labelled: ${pct(rows.filter((r) => r.c.difficultySource === 'MAINTAINER').length)}   |   docs-only: ${pct(rows.filter((r) => r.c.isDocsOnly).length)}   |   no recognised labels: ${pct(rows.filter((r) => r.c.labels.length === 0).length)}`);

  console.log('\nSamples per level (title · C · labels · repo stars):');
  for (const lv of levelsConfig.levels) {
    const sample = rows.filter((r) => r.c.level === lv.level).sort((a, b) => a.c.complexity - b.c.complexity);
    if (sample.length === 0) {
      console.log(`  L${lv.level} ${lv.name}: (none)`);
      continue;
    }
    console.log(`  L${lv.level} ${lv.name}:`);
    const picks = [0, 0.25, 0.5, 0.75, 1].map((p) => sample[Math.min(sample.length - 1, Math.floor(p * sample.length))]);
    for (const r of new Set(picks))
      console.log(`    - ${r.i.title.slice(0, 70)} · C=${r.c.complexity.toFixed(0)} ${r.c.tier} · [${r.c.labels.join(', ')}] · ${r.i.repo.stars}★`);
  }
}

const offline = process.argv.includes('--offline');
const issues = offline ? (JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as SampleIssue[]) : await fetchSamples();
report(issues);
