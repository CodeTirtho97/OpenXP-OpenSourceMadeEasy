import { Types } from 'mongoose';

let n = 0;
const DAY = 86_400_000;

export interface SeedIssue {
  title?: string;
  level: number;
  tier?: 'EASY' | 'MEDIUM' | 'HARD';
  basePoints?: number;
  labels?: string[];
  comments?: number;
  claims?: number;
  prs?: number;
  assigned?: boolean;
  state?: 'open' | 'closed';
  ageDays?: number;
  repoId?: Types.ObjectId;
  repo?: Record<string, unknown>;
}

/** A classified issue document with a full repo snapshot (for feed/suggestion tests). */
export function issueDoc(s: SeedIssue) {
  n++;
  const fullName = (s.repo?.fullName as string | undefined) ?? 'acme/app';
  return {
    nodeId: `SEED_${n}`,
    repoId: s.repoId ?? new Types.ObjectId(),
    number: n,
    title: s.title ?? `Issue ${n}`,
    url: `https://github.com/${fullName}/issues/${n}`,
    state: s.state ?? 'open',
    labels: s.labels ?? ['bug'],
    level: s.level,
    tier: s.tier ?? 'MEDIUM',
    basePoints: s.basePoints ?? 40,
    commentsCount: s.comments ?? 0,
    claimComments: s.claims ?? 0,
    linkedPrAttempts: s.prs ?? 0,
    isAssigned: s.assigned ?? false,
    createdAtGh: new Date(Date.now() - (s.ageDays ?? 1) * DAY),
    lastCheckedAt: new Date(),
    repo: {
      fullName,
      owner: fullName.split('/')[0],
      stars: 1000,
      forks: 10,
      license: 'MIT',
      primaryLanguage: 'Java',
      topLanguages: ['Java'],
      detectedTech: [],
      pushedAt: new Date(Date.now() - 2 * DAY),
      health: 80,
      mergeRate: 0.7,
      medianReplyHours: 24,
      hasContributing: true,
      hasCoc: true,
      hasCi: true,
      aiPolicy: 'NONE',
      isPractice: false,
      ...s.repo,
    },
  };
}
