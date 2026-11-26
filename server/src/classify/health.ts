import { classifierConfig, type ClassifierConfig } from '../config/index.js';

export interface HealthRepo {
  pushedAt: Date;
  medianReplyHours?: number | null;
  mergeRate?: number | null;
  hasContributing: boolean;
  hasCoc: boolean;
  hasCi: boolean;
  license?: string | null;
}

const DAY_MS = 24 * 3600 * 1000;
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Repo health 0–100: recency, maintainer reply speed, merge rate and community files. */
export function health(repo: HealthRepo, now: Date = new Date(), cfg: ClassifierConfig = classifierConfig): number {
  const h = cfg.health;
  const ageDays = (now.getTime() - repo.pushedAt.getTime()) / DAY_MS;
  const recency = ageDays <= h.recentDays ? 1 : ageDays <= h.staleDays ? h.staleRecency : 0;
  const reply = repo.medianReplyHours == null ? h.unknownReply : clamp01(1 - repo.medianReplyHours / (h.replyWindowDays * 24));
  const merge = repo.mergeRate == null ? h.unknownMerge : clamp01(repo.mergeRate);
  const community = (Number(repo.hasContributing) + Number(repo.hasCoc) + Number(repo.hasCi) + Number(!!repo.license)) / 4;
  const w = h.weights;
  return Math.round(100 * (w.recency * recency + w.reply * reply + w.merge * merge + w.community * community));
}

/** Repos below this health are hidden from the feed unless the user opts in. */
export function isLowHealth(score: number, cfg: ClassifierConfig = classifierConfig): boolean {
  return score < cfg.health.hideBelow;
}
