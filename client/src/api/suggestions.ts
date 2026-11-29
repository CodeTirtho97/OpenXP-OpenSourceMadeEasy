import type { Suggestions } from '../types/suggestions'
import { apiFetch } from './client'

/** The Dashboard's picks: next move, top matches and the starter path. */
export const fetchSuggestions = () => apiFetch<Suggestions>('/api/suggestions')
