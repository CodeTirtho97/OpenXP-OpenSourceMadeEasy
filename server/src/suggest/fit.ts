import { scoringConfig } from '../config/index.js';
import { repoMultiplier } from '../scoring/points.js';

/** The issue fields the fit score and points need (a lean feed row). */
export interface FitIssue {
  level: number;
  basePoints: number;
  commentsCount: number;
  claimComments: number;
  linkedPrAttempts: number;
  repo?: {
    primaryLanguage?: string | null;
    topLanguages?: string[] | null;
    health?: number | null;
    medianReplyHours?: number | null;
    stars?: number | null;
    hasContributing?: boolean | null;
  } | null;
}

export interface FitResult {
  fit: number;
  parts: { language: number; health: number; levelMatch: number; competition: number; reply: number };
  whyChips: string[];
}

const W = { language: 0.3, health: 0.25, levelMatch: 0.2, competition: 0.15, reply: 0.1 };
const REPLY_WINDOW_HOURS = 14 * 24;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Higher = more contested: comments, "can I take this?" comments and open PRs. */
export function competitionScore(i: Pick<FitIssue, 'commentsCount' | 'claimComments' | 'linkedPrAttempts'>): number {
  return i.commentsCount + 2 * i.claimComments + 3 * i.linkedPrAttempts;
}

export function humanizeHours(h: number): string {
  if (h < 1) return 'under an hour';
  if (h < 36) return `${Math.round(h)} hour${Math.round(h) === 1 ? '' : 's'}`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'}`;
}

/** How well an issue suits this user, 0–1 (plan §11.4), with up to 3 short reasons. */
export function fitScore(issue: FitIssue, ctx: { userLevel: number; prefs: string[] }): FitResult {
  const prefs = ctx.prefs.map((p) => p.toLowerCase());
  const primary = issue.repo?.primaryLanguage ?? '';
  const secondary = (issue.repo?.topLanguages ?? []).find((l) => prefs.includes(l.toLowerCase()));
  const language = prefs.includes(primary.toLowerCase()) ? 1 : secondary ? 0.5 : 0;
  const healthKnown = issue.repo?.health != null;
  const health = healthKnown ? clamp01(issue.repo!.health! / 100) : 0.5;
  const levelMatch = issue.level === ctx.userLevel ? 1 : issue.level === ctx.userLevel + 1 ? 0.5 : 0.3;
  const competition = 1 - Math.min(1, competitionScore(issue) / 10);
  const replyHours = issue.repo?.medianReplyHours;
  const reply = replyHours == null ? 0.3 : clamp01(1 - replyHours / REPLY_WINDOW_HOURS);
  const parts = { language, health, levelMatch, competition, reply };
  const fit = W.language * language + W.health * health + W.levelMatch * levelMatch + W.competition * competition + W.reply * reply;

  // Reasons, strongest first (weight × value), only when they're genuinely good
  const reasons: { text: string; score: number }[] = [];
  if (language === 1) reasons.push({ text: `${primary} match`, score: W.language });
  else if (secondary) reasons.push({ text: `uses ${secondary}`, score: W.language * 0.5 });
  if (levelMatch === 1) reasons.push({ text: 'right at your level', score: W.levelMatch });
  if (competition === 1) reasons.push({ text: 'no competition', score: W.competition });
  else if (competition >= 0.7) reasons.push({ text: 'little competition', score: W.competition * competition });
  if (healthKnown && health >= 0.8) reasons.push({ text: 'very healthy repo', score: W.health * health });
  else if (healthKnown && health >= 0.6) reasons.push({ text: 'healthy repo', score: W.health * health });
  if (replyHours != null && replyHours <= 72) reasons.push({ text: `maintainers reply in ~${humanizeHours(replyHours)}`, score: W.reply * reply + 0.05 });
  if (issue.repo?.hasContributing) reasons.push({ text: 'has a contributing guide', score: 0.01 });
  const whyChips = reasons
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((r) => r.text);

  return { fit: Math.round(fit * 1000) / 1000, parts, whyChips };
}

/** What a merged PR for this issue would earn before history bonuses: base × repo size × below-level. */
export function effectivePoints(issue: Pick<FitIssue, 'level' | 'basePoints' | 'repo'>, userLevel: number) {
  const multiplier = repoMultiplier(issue.repo?.stars ?? 0);
  const belowLevel = issue.level < userLevel;
  const points = Math.round(issue.basePoints * multiplier * (belowLevel ? scoringConfig.belowLevelFactor : 1));
  return { points, multiplier, belowLevel };
}
