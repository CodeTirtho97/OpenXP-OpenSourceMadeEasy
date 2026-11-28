import { Router, type Response } from 'express';
import { z } from 'zod';
import { CLAIM_STATES } from '../models/Claim.js';
import { checkClaims } from '../tracker/claimCheck.js';
import { ClaimError, createClaim, findOwnClaim, listClaims, moveClaim } from '../tracker/claims.js';
import { githubFailure, type PrsDeps } from './prs.js';

const createSchema = z.object({ issueId: z.string().min(1), state: z.enum(['WATCHING', 'COMMENTED']).default('COMMENTED') });
const patchSchema = z.object({ state: z.enum(CLAIM_STATES) });

function sendClaimError(res: Response, err: unknown) {
  if (!(err instanceof ClaimError)) throw err;
  res.status(err.status).json({ code: err.code, error: err.message, ...err.extra });
}

/** The user's claims (plan §13.1). Every route only ever sees the caller's own claims. */
export const claimsRouter = Router();

claimsRouter.get('/', async (req, res) => {
  res.json(await listClaims(req.user!, req.plan!));
});

/** Claim an issue (state COMMENTED, "I'm going for it") or save it for later (state WATCHING). */
claimsRouter.post('/', async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'issueId is required' });
  try {
    const claim = await createClaim(req.user!, req.plan!, parsed.data.issueId, parsed.data.state);
    res.status(201).json({ id: String(claim._id), state: claim.state, locked: claim.locked, issue: claim.issueRef });
  } catch (err) {
    sendClaimError(res, err);
  }
});

claimsRouter.get('/:id', async (req, res) => {
  const claim = await findOwnClaim(req.user!._id, req.params.id);
  if (!claim) return res.status(404).json({ code: 'NOT_FOUND', error: 'Claim not found.' });
  res.json({ id: String(claim._id), state: claim.state, locked: claim.locked, issue: claim.issueRef, history: claim.history });
});

claimsRouter.patch('/:id', async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ code: 'INVALID_INPUT', error: 'Unknown state' });
  try {
    const claim = await moveClaim(req.user!, req.plan!, req.params.id, parsed.data.state);
    res.json({ id: String(claim._id), state: claim.state, history: claim.history });
  } catch (err) {
    sendClaimError(res, err);
  }
});

claimsRouter.delete('/:id', async (req, res) => {
  const claim = await findOwnClaim(req.user!._id, req.params.id);
  if (!claim) return res.status(404).json({ code: 'NOT_FOUND', error: 'Claim not found.' });
  await claim.deleteOne();
  res.json({ ok: true });
});

/**
 * POST /api/claims/check: looks on GitHub for proof of each step of your open claims (your comment, the go-ahead,
 * your PR) and moves them along. Read-only. Claims checked in the last 15 minutes are skipped unless { force: true }.
 */
export function claimCheckRouter(deps: PrsDeps): Router {
  const router = Router();
  router.post('/check', async (req, res) => {
    const force = req.body?.force === true;
    try {
      const gh = await deps.clientFor(req.user!._id);
      res.json(await checkClaims(req.user!, req.plan!, gh, { force }));
    } catch (err) {
      await githubFailure(res, err, deps, req.user!._id);
    }
  });
  return router;
}
