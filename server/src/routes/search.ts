import { Router, type Request } from 'express';
import { z } from 'zod';
import { PlanLimitError, QuotaExceededError, type SearchService } from '../fetch/searchService.js';

const listParam = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).flatMap((s) => s.split(','))));

const term = z.string().trim().min(1).max(40);

export const searchBodySchema = z.object({
  languages: z.array(term).min(1, 'Pick at least one language').max(10),
  minStars: z.number().int().min(0).max(1_000_000).default(10),
  topics: z.array(term).max(5).default([]),
  force: z.boolean().default(false),
});

const statusQuerySchema = z.object({
  languages: listParam.pipe(z.array(term).min(1).max(10)),
  minStars: z.coerce.number().int().min(0).max(1_000_000).default(10),
  topics: listParam.pipe(z.array(term).max(5)),
});

/** Starts GitHub searches and reports their status (only a fresh fetch costs daily quota). */
export function searchRouter(service: SearchService): Router {
  const router = Router();

  /** Start (or reuse) a fetch. Free when the shared cache is fresh or a fetch is already running. */
  router.post('/', async (req: Request, res) => {
    const parsed = searchBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: parsed.error.issues[0]?.message ?? 'Invalid search' });
    const { force, ...filters } = parsed.data;
    if (!req.user!.firstSearchAt) await req.user!.updateOne({ $set: { firstSearchAt: new Date() } }); // onboarding
    try {
      res.json(await service.search(req.user!, req.plan!, filters, force));
    } catch (err) {
      if (err instanceof PlanLimitError)
        return res.status(403).json({ code: 'PLAN_LIMIT', feature: err.feature, limit: err.limit, requiredPlan: 'pro', error: err.message });
      if (err instanceof QuotaExceededError)
        return res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          feature: 'freshFetches',
          limit: err.quota.limit,
          used: err.quota.used,
          resetsAt: err.quota.resetsAt,
          error: err.message,
        });
      throw err;
    }
  });

  /** Status of a search by its filters (never starts a fetch). */
  router.get('/status', async (req, res) => {
    const parsed = statusQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Expected languages, minStars and topics' });
    res.json(await service.status(parsed.data));
  });

  /** Status by key (the client polls this every 2s while a fetch runs). */
  router.get('/:key/status', async (req, res) => {
    res.json(await service.status(req.params.key));
  });

  return router;
}
