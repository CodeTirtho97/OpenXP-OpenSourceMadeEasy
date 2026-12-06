import { z } from 'zod';
import levelsJson from './levels.json' with { type: 'json' };
import scoringJson from './scoring.json' with { type: 'json' };
import classifierJson from './classifier.json' with { type: 'json' };
import labelDictionaryJson from './label-dictionary.json' with { type: 'json' };
import plansJson from './plans.json' with { type: 'json' };
import cacheJson from './cache.json' with { type: 'json' };
import starterReposJson from './starter-repos.json' with { type: 'json' };
import techDetectionJson from './tech-detection.json' with { type: 'json' };
import githubJson from './github.json' with { type: 'json' };
import techDocsJson from './tech-docs.json' with { type: 'json' };
import learningJson from './learning-resources.json' with { type: 'json' };
import programsJson from './programs.json' with { type: 'json' };
import templatesJson from './templates.json' with { type: 'json' };

const tierPoints = z.object({ EASY: z.number(), MEDIUM: z.number(), HARD: z.number() });

const levelsSchema = z
  .object({
    levels: z
      .array(z.object({ level: z.number().int(), name: z.string(), minPoints: z.number().min(0), points: tierPoints }))
      .min(1),
    taskExamples: z.record(z.string(), tierExamples()),
  })
  .superRefine((cfg, ctx) => {
    cfg.levels.forEach((l, i) => {
      if (l.level !== i + 1) ctx.addIssue({ code: 'custom', message: `levels must be numbered 1..n in order (got ${l.level} at index ${i})` });
      if (i > 0 && l.minPoints <= cfg.levels[i - 1].minPoints)
        ctx.addIssue({ code: 'custom', message: `minPoints must increase (level ${l.level})` });
    });
  });

function tierExamples() {
  return z.object({ EASY: z.string(), MEDIUM: z.string(), HARD: z.string() });
}

const scoringSchema = z.object({
  repoMultipliers: z.array(z.object({ maxStarsExclusive: z.number().nullable(), multiplier: z.number() })).min(1),
  belowLevelFactor: z.number(),
  docsOnlyMaxUserLevel: z.number().int(),
  maxEasyPerRepoPerLevel: z.number().int(),
  practiceRepoPoints: z.number(),
  practiceRepoMaxScored: z.number().int(),
  bonusFirstPrInNewOrg: z.number(),
  bonusRepeatRepoFactor: z.number(),
});

const classifierSchema = z.object({
  weights: z.object({ labels: z.number(), text: z.number(), discussion: z.number(), repoSize: z.number() }),
  labelValues: z.record(z.string(), z.number()),
  noLabelDefault: z.number(),
  // Complexity range that maps onto the 21 level/tier slots (calibrated on real issues).
  slotRange: z.object({ minC: z.number(), maxC: z.number() }).refine((r) => r.maxC > r.minC, { message: 'maxC must be greater than minC' }),
  // Non-docs issues may be Level 1 only up to this slot (0 = just the very easiest slot, L1 EASY).
  level1NonDocsMaxSlot: z.number().int().min(-1).max(2),
  hardKeywords: z.array(z.string()),
  maintainerOverrides: z.record(z.string(), z.enum(['EASY', 'MEDIUM', 'HARD'])),
  text: z.object({
    lengthBuckets: z.array(z.object({ maxCharsExclusive: z.number(), points: z.number() })),
    lengthMaxPoints: z.number(),
    stackTraceBonus: z.number(),
    filePathPoints: z.number(),
    filePathCap: z.number(),
    hardKeywordPoints: z.number(),
    hardKeywordCap: z.number(),
  }),
  discussion: z.object({ pointsPerComment: z.number(), needsDesignBonus: z.number() }),
  repoSize: z.object({ starsFactor: z.number(), contributorsFactor: z.number() }),
  health: z.object({
    weights: z.object({ recency: z.number(), reply: z.number(), merge: z.number(), community: z.number() }),
    recentDays: z.number(),
    staleDays: z.number(),
    staleRecency: z.number(),
    replyWindowDays: z.number(),
    unknownReply: z.number(),
    unknownMerge: z.number(),
    hideBelow: z.number(),
  }),
});

const labelDictionarySchema = z.object({
  exact: z.record(z.string(), z.string()),
  patterns: z.array(
    z.object({
      regex: z.string().refine(
        (r) => {
          try {
            new RegExp(r);
            return true;
          } catch {
            return false;
          }
        },
        { message: 'invalid regular expression' },
      ),
      canonical: z.string(),
    }),
  ),
});

const limit = z.number().int().min(0).nullable(); // null = unlimited
const planLimitsSchema = z.object({
  freshFetchesPerDay: limit,
  maxLanguagesPerSearch: limit,
  maxActiveClaims: limit,
  maxSavedPresets: limit,
  maxWatchedPrs: limit,
  prSyncsPerDay: limit,
  gsocRefreshesPerDay: limit,
  resumeFormats: z.array(z.enum(['md', 'tex'])),
  apiRequestsPerMinute: z.number().int().min(1),
});
const plansSchema = z.object({ plans: z.object({ free: planLimitsSchema, pro: planLimitsSchema, admin: planLimitsSchema }) });

const positiveInt = z.number().int().min(1);
const cacheSchema = z.object({
  issueTtlHours: z.number().positive(),
  repoStatsTtlDays: z.number().positive(),
  minResultsBeforeWidening: positiveInt,
  recheckCooldownMinutes: z.number().min(0),
  runningTimeoutMinutes: positiveInt,
  pushedWithinDays: positiveInt,
  maxReposPerSearch: positiveInt,
  maxReposPerIssueQuery: positiveInt,
  searchQueryMaxChars: positiveInt,
  issuePagesPerQuery: z.number().int().min(1).max(10),
  graphqlRepoBatchSize: positiveInt,
  competitionBatchSize: z.number().int().min(1).max(100),
  maxConcurrentFetchJobs: positiveInt,
  staleIssueDays: positiveInt,
  minIssuesBeforeLabelSearch: z.number().int().min(0),
  labelSearchMaxNewRepos: positiveInt,
});
const starterReposSchema = z.array(z.object({ fullName: z.string().regex(/^[\w.-]+\/[\w.-]+$/), practice: z.boolean(), note: z.string().optional() }));
const techDetectionSchema = z.record(z.string(), z.record(z.string(), z.string()));
const validRegex = z.string().refine(
  (r) => {
    try {
      new RegExp(r);
      return true;
    } catch {
      return false;
    }
  },
  { message: 'invalid regular expression' },
);
const githubSchema = z.object({ botLogins: z.array(z.string()), claimCommentPattern: validRegex, aiPolicyPattern: validRegex });

const url = z.url();
const techDocsSchema = z.record(z.string(), z.object({ docs: url, reference: url.optional(), testing: z.array(url).optional(), note: z.string().optional() }));
const learningSchema = z.array(
  z.object({
    title: z.string(),
    url,
    tag: z.string(),
    /** One line on what you get from it (shown on the Wiki). */
    blurb: z.string().optional(),
    kind: z.enum(['guide', 'interactive', 'book', 'docs', 'tool', 'practice', 'course']).optional(),
  }),
);
const programsSchema = z.array(z.object({ name: z.string(), url, who: z.string(), window: z.string(), notes: z.string() }));
const templatesSchema = z.array(z.object({ id: z.string(), title: z.string(), when: z.string(), text: z.string() }));

function load<T>(name: string, schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`).join('\n');
    throw new Error(`Invalid config file ${name}:\n${problems}`);
  }
  return parsed.data;
}

export const levelsConfig = load('levels.json', levelsSchema, levelsJson);
export const scoringConfig = load('scoring.json', scoringSchema, scoringJson);
export const classifierConfig = load('classifier.json', classifierSchema, classifierJson);
export const labelDictionary = load('label-dictionary.json', labelDictionarySchema, labelDictionaryJson);
export const plansConfig = load('plans.json', plansSchema, plansJson);
export const cacheConfig = load('cache.json', cacheSchema, cacheJson);
export const starterRepos = load('starter-repos.json', starterReposSchema, starterReposJson);
export const techDetection = load('tech-detection.json', techDetectionSchema, techDetectionJson);
export const githubConfig = load('github.json', githubSchema, githubJson);
export const techDocs = load('tech-docs.json', techDocsSchema, techDocsJson);
export const learningResources = load('learning-resources.json', learningSchema, learningJson);
export const programs = load('programs.json', programsSchema, programsJson);
export const templates = load('templates.json', templatesSchema, templatesJson);

export type Tier = 'EASY' | 'MEDIUM' | 'HARD';
export type LevelsConfig = typeof levelsConfig;
export type ClassifierConfig = typeof classifierConfig;
export type LabelDictionary = typeof labelDictionary;
export type PlanName = keyof typeof plansConfig.plans;
export type PlanLimits = typeof plansConfig.plans.free;
export type CacheConfig = typeof cacheConfig;
export type GithubConfig = typeof githubConfig;
