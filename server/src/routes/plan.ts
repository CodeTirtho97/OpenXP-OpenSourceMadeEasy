import { Router } from 'express';
import { limitsFor } from '../plans/plans.js';
import { nextUtcMidnight, usageToday } from '../plans/quota.js';

export const planRouter = Router();

/** Powers the usage meter: the plan, its limits, and what was used today. */
planRouter.get('/', async (req, res) => {
  const plan = req.plan!;
  res.json({ plan, limits: limitsFor(plan), usage: await usageToday(req.user!._id), resetsAt: nextUtcMidnight() });
});
