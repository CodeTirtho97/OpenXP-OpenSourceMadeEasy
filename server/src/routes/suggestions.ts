import { Router } from 'express';
import { getSuggestions } from '../suggest/suggestions.js';

/** Dashboard suggestions: Top 3, Next up, starter path and the weekly goal. */
export const suggestionsRouter = Router();

suggestionsRouter.get('/', async (req, res) => {
  res.json(await getSuggestions(req.user!));
});
