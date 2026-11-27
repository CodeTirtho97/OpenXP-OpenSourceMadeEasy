import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { learningResources, programs, templates } from '../config/index.js';
import { requireDb } from '../middleware/requireDb.js';
import { Repo } from '../models/Repo.js';
import { docsLinksFor } from '../resources/docsLinks.js';

/** Public and read-only: the learning hub's content (plan §12.2). */
export const resourcesRouter = Router();

resourcesRouter.get('/resources', (_req, res) => {
  res.json({ learning: learningResources, programs, templates });
});

/** Where to read before contributing to a repo (plan §12.1). */
export const repoDocsRouter = Router();

repoDocsRouter.get('/:id/docs', requireDb, async (req, res) => {
  if (!isValidObjectId(req.params.id)) return res.status(404).json({ code: 'NOT_FOUND', error: 'Repo not found' });
  const repo = await Repo.findById(req.params.id)
    .select('fullName defaultBranch contributingUrl hasContributing hasDocsFolder languages primaryLanguage detectedTech')
    .lean();
  if (!repo) return res.status(404).json({ code: 'NOT_FOUND', error: 'Repo not found' });
  res.json({ repo: repo.fullName, links: docsLinksFor(repo) });
});
